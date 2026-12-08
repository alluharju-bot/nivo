"""
Nivo Headless Cycles GPU Worker (Blender 4.x / 5.0+)

Auto-detects the best GPU backend available on the user's machine:
  OPTIX (NVIDIA RTX) -> CUDA (NVIDIA GTX) -> HIP (AMD) -> ONEAPI (Intel Arc) -> METAL (Apple) -> CPU

Imports scene.glb exported from Nivo, applies exact Nivo lighting/HDRI/camera poses,
renders only unique frames (skipping reused still holds), generates live JPEG previews
and EWMA remaining-time estimates, and encodes H.264 MP4 or lossless PNG ZIP output.
"""
import json
import math
import os
import shutil
import sys
import time
import traceback
import zipfile
from fractions import Fraction
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Vector


def parse_args():
    argv = sys.argv
    if '--' in argv:
        argv = argv[argv.index('--') + 1 :]
    else:
        argv = []
    args = {}
    i = 0
    while i < len(argv):
        if argv[i] == '--probe':
            args['probe'] = True
            i += 1
        elif argv[i] == '--job' and i + 1 < len(argv):
            args['job'] = argv[i + 1]
            i += 2
        else:
            i += 1
    return args


def emit(prefix, payload):
    print(f'{prefix}:{json.dumps(payload, ensure_ascii=False)}', flush=True)


def detect_gpu_backend(preferred=None):
    prefs = bpy.context.preferences.addons['cycles'].preferences
    order = ['OPTIX', 'CUDA', 'HIP', 'ONEAPI', 'METAL']
    if preferred in order:
        order = [preferred] + [t for t in order if t != preferred]

    found_devices = []
    chosen_backend = 'CPU'
    chosen_device = 'CPU'

    for backend in order:
        try:
            prefs.compute_device_type = backend
            prefs.get_devices()
            matching = [d for d in prefs.devices if d.type == backend]
            if matching:
                for d in prefs.devices:
                    d.use = d.type == backend
                chosen_backend = backend
                chosen_device = ', '.join(d.name for d in matching)
                found_devices = [{'name': d.name, 'type': d.type, 'use': d.use} for d in matching]
                break
        except Exception:
            continue

    if chosen_backend == 'CPU':
        prefs.compute_device_type = 'NONE'
        prefs.get_devices()
        cpus = [d for d in prefs.devices if d.type == 'CPU']
        for d in prefs.devices:
            d.use = d.type == 'CPU'
        chosen_device = cpus[0].name if cpus else 'CPU'
        found_devices = [{'name': d.name, 'type': d.type, 'use': d.use} for d in cpus]

    return chosen_backend, chosen_device, found_devices


def hex_to_linear_rgb(color_hex):
    if isinstance(color_hex, (list, tuple)) and len(color_hex) >= 3:
        return (float(color_hex[0]), float(color_hex[1]), float(color_hex[2]))
    s = str(color_hex or '#ffffff').lstrip('#')
    if len(s) == 3:
        s = ''.join(c * 2 for c in s)
    r = int(s[0:2], 16) / 255.0
    g = int(s[2:4], 16) / 255.0
    b = int(s[4:6], 16) / 255.0

    def srgb_to_lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (srgb_to_lin(r), srgb_to_lin(g), srgb_to_lin(b))


def setup_world(scene, lighting, hdri_path, physical_sky=False):
    world = bpy.data.worlds.new('NivoWorld')
    scene.world = world
    if hasattr(world, 'use_nodes'):
        world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputWorld')
    mix = nt.nodes.new('ShaderNodeMixShader')
    lp = nt.nodes.new('ShaderNodeLightPath')
    bg_cam = nt.nodes.new('ShaderNodeBackground')
    bg_env = nt.nodes.new('ShaderNodeBackground')

    bg_rgb = hex_to_linear_rgb(lighting.get('backgroundColor', '#e8ece9'))
    bg_cam.inputs['Color'].default_value = (*bg_rgb, 1.0)
    bg_cam.inputs['Strength'].default_value = 1.0

    env_strength = float(lighting.get('environmentIntensity', 0.7))
    bg_env.inputs['Strength'].default_value = env_strength

    sun = lighting.get('sun') or {}
    use_sky = bool(physical_sky) and bool(sun.get('enabled')) and float(sun.get('power', 0)) > 0
    sky_applied = False
    if use_sky:
        try:
            sky = nt.nodes.new('ShaderNodeTexSky')
            for sky_type in ('MULTIPLE_SCATTERING', 'SINGLE_SCATTERING', 'NISHITA'):
                try:
                    sky.sky_type = sky_type
                    break
                except Exception:
                    continue
            if hasattr(sky, 'sun_disc'):
                # Dedicated NivoSun lamp controls direct sun power/softness/color cleanly.
                sky.sun_disc = False
            d = Vector(sun.get('direction', (0.5, 0.5, 0.7)))
            if d.length > 1e-6:
                d.normalize()
                elev = math.asin(max(-1.0, min(1.0, d.z)))
                az = math.atan2(d.x, d.y)
                if hasattr(sky, 'sun_elevation'):
                    sky.sun_elevation = max(math.radians(1.0), elev)
                if hasattr(sky, 'sun_rotation'):
                    sky.sun_rotation = az
            if hasattr(sky, 'air_density'):
                sky.air_density = 1.0
            if hasattr(sky, 'ozone_density'):
                sky.ozone_density = 1.0
            # Physical sky radiance is significantly brighter than the studio HDRI; normalize to Nivo's exposure scale.
            bg_env.inputs['Strength'].default_value = max(0.0, env_strength * 0.16)
            nt.links.new(sky.outputs['Color'], bg_env.inputs['Color'])
            sky_applied = True
        except Exception:
            sky_applied = False

    if not sky_applied and hdri_path and os.path.isfile(hdri_path):
        tex_coord = nt.nodes.new('ShaderNodeTexCoord')
        mapping = nt.nodes.new('ShaderNodeMapping')
        rot_deg = float(lighting.get('lightRotation', 0.0))
        # Match Three.js studio environment Z rotation
        mapping.inputs['Rotation'].default_value = (0.0, 0.0, math.radians(rot_deg))
        env_tex = nt.nodes.new('ShaderNodeTexEnvironment')
        env_tex.image = bpy.data.images.load(hdri_path, check_existing=True)
        nt.links.new(tex_coord.outputs['Generated'], mapping.inputs['Vector'])
        nt.links.new(mapping.outputs['Vector'], env_tex.inputs['Vector'])
        nt.links.new(env_tex.outputs['Color'], bg_env.inputs['Color'])
    elif not sky_applied:
        bg_env.inputs['Color'].default_value = (*bg_rgb, 1.0)

    nt.links.new(lp.outputs['Is Camera Ray'], mix.inputs['Fac'])
    nt.links.new(bg_env.outputs['Background'], mix.inputs[1])
    nt.links.new(bg_cam.outputs['Background'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    return sky_applied


def orient_light(obj, position, target, up_vec=None):
    pos = Vector(position)
    tgt = Vector(target)
    obj.location = pos
    direction = tgt - pos
    if direction.length < 1e-6:
        direction = Vector((0.0, 0.0, -1.0))
    else:
        direction.normalize()
    if up_vec is not None:
        up = Vector(up_vec)
        if up.length > 1e-6:
            up.normalize()
            # Build exact right-handed basis where -Z points along direction and +Y aligns with up.
            back = -direction
            right = up.cross(back)
            if right.length > 1e-6:
                right.normalize()
                ortho_up = back.cross(right).normalized()
                basis = Matrix((
                    (right.x, ortho_up.x, back.x),
                    (right.y, ortho_up.y, back.y),
                    (right.z, ortho_up.z, back.z),
                ))
                quat = basis.to_quaternion()
                if obj.rotation_mode == 'QUATERNION':
                    obj.rotation_quaternion = quat
                else:
                    obj.rotation_euler = quat.to_euler()
                return
    quat = direction.to_track_quat('-Z', 'Y')
    if obj.rotation_mode == 'QUATERNION':
        obj.rotation_quaternion = quat
    else:
        obj.rotation_euler = quat.to_euler()


def camera_pose(position, target, lens, sensor_width, res_x, res_y, vertical_shift=False):
    pos = Vector(position)
    tgt = Vector(target)
    direction = tgt - pos
    if direction.length < 1e-6:
        direction = Vector((0.0, 0.0, -1.0))
    else:
        direction.normalize()
    if vertical_shift:
        horiz = Vector((direction.x, direction.y, 0.0))
        if horiz.length > 0.15:
            pitch = math.atan2(direction.z, horiz.length)
            horiz.normalize()
            quat = horiz.to_track_quat('-Z', 'Y')
            # Blender shift_y is normalized by the larger image dimension (sensor_width for AUTO fit).
            shift_y = (lens / max(1.0, sensor_width)) * math.tan(pitch)
            shift_y = max(-0.45, min(0.45, shift_y))
            return quat, shift_y
    return direction.to_track_quat('-Z', 'Y'), 0.0


def upgrade_architectural_glass():
    """Bypass Cycles shadow rays on transmissive glass materials so sunlight and
    interior lights pass cleanly without caustic noise while camera/reflection
    rays preserve full physical refraction and reflections."""
    upgraded = 0
    for mat in bpy.data.materials:
        if not getattr(mat, 'use_nodes', False) or not mat.node_tree:
            continue
        nt = mat.node_tree
        bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        mat_out = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None)
        if not bsdf or not mat_out:
            continue
        trans_inp = bsdf.inputs.get('Transmission Weight') or bsdf.inputs.get('Transmission')
        if not trans_inp:
            continue
        if not trans_inp.is_linked and float(trans_inp.default_value) <= 0.3:
            continue
        # Only patch if Principled BSDF directly drives Surface output (avoid double-patching)
        surf_in = mat_out.inputs.get('Surface')
        if not surf_in or not surf_in.is_linked:
            continue
        if surf_in.links[0].from_node != bsdf:
            continue

        lp = nt.nodes.new('ShaderNodeLightPath')
        transp = nt.nodes.new('ShaderNodeBsdfTransparent')
        mix = nt.nodes.new('ShaderNodeMixShader')

        # Gently tint shadow transparency toward base color so dark glass keeps a soft tint
        base_inp = bsdf.inputs.get('Base Color')
        if base_inp and not base_inp.is_linked:
            bc = base_inp.default_value
            transp.inputs['Color'].default_value = (
                0.35 + 0.65 * float(bc[0]),
                0.35 + 0.65 * float(bc[1]),
                0.35 + 0.65 * float(bc[2]),
                1.0,
            )
        else:
            transp.inputs['Color'].default_value = (0.95, 0.95, 0.95, 1.0)

        nt.links.remove(surf_in.links[0])
        nt.links.new(lp.outputs['Is Shadow Ray'], mix.inputs['Fac'])
        nt.links.new(bsdf.outputs['BSDF'], mix.inputs[1])
        nt.links.new(transp.outputs['BSDF'], mix.inputs[2])
        nt.links.new(mix.outputs['Shader'], surf_in)
        upgraded += 1
    return upgraded


def apply_micro_bevel(bevel_mm):
    """Apply Cycles raytraced micro-bevel normals to opaque CAD materials so
    razor-sharp 90-degree edges catch realistic specular highlights without
    altering geometry."""
    radius = max(0.0, min(0.005, float(bevel_mm) * 0.001))
    if radius <= 1e-6:
        return 0
    patched = 0
    for mat in bpy.data.materials:
        if mat.name == 'NivoStudioFloorMat':
            continue
        if not getattr(mat, 'use_nodes', False) or not mat.node_tree:
            continue
        nt = mat.node_tree
        bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not bsdf:
            continue
        # Skip transparent glass and pure light emitters
        trans_inp = bsdf.inputs.get('Transmission Weight') or bsdf.inputs.get('Transmission')
        if trans_inp and not trans_inp.is_linked and float(trans_inp.default_value) > 0.3:
            continue
        em_inp = bsdf.inputs.get('Emission Strength')
        if em_inp and not em_inp.is_linked and float(em_inp.default_value) > 0.5:
            continue
        normal_inp = bsdf.inputs.get('Normal')
        if not normal_inp:
            continue
        if any(n.type == 'BEVEL' for n in nt.nodes):
            continue
        bevel = nt.nodes.new('ShaderNodeBevel')
        bevel.samples = 4
        bevel.inputs['Radius'].default_value = radius
        if normal_inp.is_linked:
            src_socket = normal_inp.links[0].from_socket
            nt.links.remove(normal_inp.links[0])
            nt.links.new(src_socket, bevel.inputs['Normal'])
        nt.links.new(bevel.outputs['Normal'], normal_inp)
        patched += 1
    return patched


def isolate_analytic_led_meshes(analytic_body_ids):
    """For LED bodies represented by analytic Cycles AREA/DISK lights, restrict
    their mesh emission to camera & glossy rays so diffuse/shadow rays sample
    ONLY the clean analytic lights (zero double-lighting and dramatically less
    interior noise)."""
    id_set = set(analytic_body_ids or [])
    if not id_set:
        return 0
    patched = 0
    for obj in bpy.data.objects:
        if obj.type != 'MESH' or not obj.data:
            continue
        nid = obj.get('nivoId')
        if nid not in id_set:
            continue
        for slot_idx, mat in enumerate(obj.data.materials):
            if not mat or not getattr(mat, 'use_nodes', False) or not mat.node_tree:
                continue
            nt_check = mat.node_tree
            bsdf_check = next((n for n in nt_check.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if not bsdf_check:
                continue
            em_check = bsdf_check.inputs.get('Emission Strength')
            if not em_check or (not em_check.is_linked and float(em_check.default_value) <= 0.0):
                continue
            # Clone material if shared so non-analytic bodies keep full mesh emission.
            if mat.users > 1:
                mat = mat.copy()
                obj.data.materials[slot_idx] = mat
            nt = mat.node_tree
            bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            em_inp = bsdf.inputs.get('Emission Strength') if bsdf else None
            if not bsdf or not em_inp:
                continue
            if any(n.name == 'NivoLedRayGate' for n in nt.nodes):
                continue
            lp = nt.nodes.new('ShaderNodeLightPath')
            gate = nt.nodes.new('ShaderNodeMath')
            gate.name = 'NivoLedRayGate'
            gate.operation = 'MAXIMUM'
            nt.links.new(lp.outputs['Is Camera Ray'], gate.inputs[0])
            nt.links.new(lp.outputs['Is Glossy Ray'], gate.inputs[1])

            mult = nt.nodes.new('ShaderNodeMath')
            mult.operation = 'MULTIPLY'
            if em_inp.is_linked:
                src = em_inp.links[0].from_socket
                nt.links.remove(em_inp.links[0])
                nt.links.new(src, mult.inputs[0])
            else:
                mult.inputs[0].default_value = float(em_inp.default_value)
            nt.links.new(gate.outputs['Value'], mult.inputs[1])
            nt.links.new(mult.outputs['Value'], em_inp)
            patched += 1
    return patched


def setup_compositor_bloom(scene, enabled, look='standard', look_strength=0.5):
    stylized = look in ('soft', 'dream', 'mist') and float(look_strength or 0.0) > 0.0
    if not enabled and not stylized:
        if hasattr(scene, 'compositing_node_group'):
            scene.compositing_node_group = None
        return False

    amt = max(0.0, min(1.0, float(look_strength if look_strength is not None else 0.5)))
    # Combine subtle LED bloom with optional Nivo stylized look (soft/dream/mist).
    threshold = 1.8
    strength = 0.22 if enabled else 0.0
    size = 0.6
    haze = 0.0
    if stylized:
        if look == 'soft':
            threshold = 0.9
            strength = max(strength, 0.25 + 0.35 * amt)
            size = 0.7
        elif look == 'dream':
            threshold = 0.65
            strength = max(strength, 0.35 + 0.55 * amt)
            size = 0.85
            haze = 0.08 * amt
        elif look == 'mist':
            threshold = 1.0
            strength = max(strength, 0.15 + 0.25 * amt)
            size = 0.75
            haze = 0.26 * amt

    # Blender 5.0+ uses scene.compositing_node_group + socket-based CompositorNodeGlare
    if hasattr(scene, 'compositing_node_group'):
        nt = bpy.data.node_groups.new('NivoBloomCompositor', 'CompositorNodeTree')
        scene.compositing_node_group = nt
        nt.interface.new_socket(name='Image', in_out='OUTPUT', socket_type='NodeSocketColor')
        rl = nt.nodes.new('CompositorNodeRLayers')
        gl = nt.nodes.new('CompositorNodeGlare')
        go = nt.nodes.new('NodeGroupOutput')
        for name, val in [
            ('Type', 'Fog Glow'),
            ('Quality', 'High'),
            ('Threshold', threshold),
            ('Strength', strength),
            ('Size', size),
            ('Smoothness', 0.2),
        ]:
            if name in gl.inputs:
                try:
                    gl.inputs[name].default_value = val
                except Exception:
                    pass
        nt.links.new(rl.outputs['Image'], gl.inputs['Image'])
        last_socket = gl.outputs['Image']
        if haze > 1e-4:
            try:
                mix_haze = nt.nodes.new('ShaderNodeMix')
                mix_haze.data_type = 'RGBA'
                mix_haze.inputs['Factor'].default_value = haze
                mix_haze.inputs['B'].default_value = (0.72, 0.77, 0.80, 1.0)
                nt.links.new(last_socket, mix_haze.inputs['A'])
                last_socket = mix_haze.outputs['Result']
            except Exception:
                pass
        nt.links.new(last_socket, go.inputs['Image'])
        return True
    # Blender 4.x fallback
    if hasattr(scene, 'use_nodes'):
        scene.use_nodes = True
        nt = scene.node_tree
        nt.nodes.clear()
        rl = nt.nodes.new('CompositorNodeRLayers')
        gl = nt.nodes.new('CompositorNodeGlare')
        comp = nt.nodes.new('CompositorNodeComposite')
        if hasattr(gl, 'glare_type'):
            gl.glare_type = 'FOG_GLOW'
        if hasattr(gl, 'quality'):
            gl.quality = 'HIGH'
        if hasattr(gl, 'mix'):
            gl.mix = max(-0.95, min(0.5, -1.0 + strength))
        if hasattr(gl, 'threshold'):
            gl.threshold = threshold
        if hasattr(gl, 'size'):
            gl.size = 7
        nt.links.new(rl.outputs['Image'], gl.inputs['Image'])
        nt.links.new(gl.outputs['Image'], comp.inputs['Image'])
        return True
    return False


def setup_lights_and_floor(scene, lighting):
    created_lights = {}

    # 1. Studio area light panels (softKey, softFill)
    for idx, panel in enumerate(lighting.get('studioPanels', [])):
        if float(panel.get('intensity', 0)) <= 0:
            continue
        ld = bpy.data.lights.new(name=f'NivoStudioPanel_{idx}', type='AREA')
        ld.shape = 'RECTANGLE'
        ld.size = max(0.01, float(panel.get('width', 1.0)))
        ld.size_y = max(0.01, float(panel.get('height', 1.0)))
        ld.color = hex_to_linear_rgb(panel.get('color', '#ffffff'))
        # Three.js RectAreaLight intensity is radiance; Cycles AREA power (W) = intensity * pi * area
        area = ld.size * ld.size_y
        ld.energy = float(panel['intensity']) * math.pi * area
        if hasattr(ld, 'use_multiple_importance_sampling'):
            ld.use_multiple_importance_sampling = True
        lo = bpy.data.objects.new(name=ld.name, object_data=ld)
        lo.visible_camera = False
        scene.collection.objects.link(lo)
        orient_light(lo, panel['position'], panel['target'])

    # 2. Sun light
    sun = lighting.get('sun')
    if sun and sun.get('enabled') and float(sun.get('power', 0)) > 0:
        ld = bpy.data.lights.new(name='NivoSun', type='SUN')
        ld.color = hex_to_linear_rgb(sun.get('color', '#fff1d6'))
        ld.energy = float(sun.get('power', 1.0)) * 3.0
        ld.angle = math.radians(max(0.1, min(15.0, float(sun.get('softness', 0.53)))))
        lo = bpy.data.objects.new(name=ld.name, object_data=ld)
        scene.collection.objects.link(lo)
        d = Vector(sun['direction'])
        orient_light(lo, d * 10.0, (0.0, 0.0, 0.0))

    for idx, point in enumerate(lighting.get('pointLights', [])):
        ld = bpy.data.lights.new(name=f'NivoPoint_{idx}', type='POINT')
        ld.color = hex_to_linear_rgb(point['color'])
        # Isotropic radiant intensity per steradian -> total power in watts.
        ld.energy = float(point['intensity']) * 4.0 * math.pi
        ld.shadow_soft_size = 0.0
        lo = bpy.data.objects.new(name=ld.name, object_data=ld)
        lo.location = Vector(point['position'])
        lo.visible_camera = False
        scene.collection.objects.link(lo)

        if point.get('bodyId'):
            created_lights[ld.name] = {
                'object': lo,
                'basePos': lo.location.copy(),
                'bodyId': point['bodyId'],
            }

    # 3. Part spotlights
    for idx, spot in enumerate(lighting.get('spotLights', [])):
        if float(spot.get('intensity', 0)) <= 0:
            continue
        ld = bpy.data.lights.new(name=f'NivoSpot_{idx}', type='SPOT')
        ld.color = hex_to_linear_rgb(spot.get('color', '#ffffff'))
        # Three.js SpotLight intensity in metres (candela) -> Cycles Watts (~4*pi*I)
        ld.energy = float(spot['intensity']) * 4.0 * math.pi
        ld.spot_size = math.radians(max(1.0, min(175.0, float(spot.get('angleDeg', 60.0)))))
        ld.spot_blend = float(spot.get('penumbra', 0.35))
        ld.shadow_soft_size = 0.02
        lo = bpy.data.objects.new(name=ld.name, object_data=ld)
        scene.collection.objects.link(lo)
        pos = Vector(spot['position'])
        direction = Vector(spot['direction'])
        orient_light(lo, pos, pos + direction)
        created_lights[spot['id']] = {
            'object': lo,
            'basePos': pos.copy(),
            'baseDir': direction.copy(),
            'baseUp': None,
            'bodyId': spot.get('bodyId'),
        }

    # 3b. Analytic surface LED strips & circular LED fixtures (Cycles AREA RECTANGLE / DISK)
    area_light_count = 0
    for idx, area_spec in enumerate(lighting.get('areaLights', [])):
        intensity = float(area_spec.get('intensity', 0))
        if intensity <= 0:
            continue
        shape = str(area_spec.get('shape', 'RECTANGLE')).upper()
        ld = bpy.data.lights.new(name=f'NivoLedArea_{idx}', type='AREA')
        ld.color = hex_to_linear_rgb(area_spec.get('color', '#ffffff'))
        w = max(0.002, float(area_spec.get('width', 0.1)))
        h = max(0.002, float(area_spec.get('height', w)))
        if shape == 'DISK':
            ld.shape = 'DISK'
            ld.size = w
            surface_area = math.pi * (w * 0.5) ** 2
        else:
            ld.shape = 'RECTANGLE'
            ld.size = w
            ld.size_y = h
            surface_area = w * h
        ld.energy = intensity * math.pi * surface_area
        if hasattr(ld, 'spread'):
            ld.spread = math.pi
        if hasattr(ld, 'use_multiple_importance_sampling'):
            ld.use_multiple_importance_sampling = True
        lo = bpy.data.objects.new(name=ld.name, object_data=ld)
        # Emissive mesh stays visible to camera & glossy reflections; AREA handles clean diffuse/MIS lighting.
        lo.visible_camera = False
        lo.visible_glossy = False
        scene.collection.objects.link(lo)
        pos = Vector(area_spec['position'])
        direction = Vector(area_spec['direction'])
        up = Vector(area_spec['up']) if area_spec.get('up') else None
        orient_light(lo, pos, pos + direction, up)
        created_lights[area_spec['id']] = {
            'object': lo,
            'basePos': pos.copy(),
            'baseDir': direction.copy(),
            'baseUp': up.copy() if up is not None else None,
            'bodyId': area_spec.get('bodyId'),
        }
        area_light_count += 1

    # 4. Optional matte studio floor
    floor_info = lighting.get('floor')
    if floor_info and floor_info.get('visible'):
        size = max(1.0, float(floor_info.get('size', 40.0)))
        bpy.ops.mesh.primitive_plane_add(size=size, location=tuple(floor_info['position']))
        floor_obj = bpy.context.active_object
        floor_obj.name = 'NivoStudioFloor'
        mat = bpy.data.materials.new('NivoStudioFloorMat')
        if hasattr(mat, 'use_nodes'):
            mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get('Principled BSDF')
        if bsdf:
            rgb = hex_to_linear_rgb(floor_info.get('color', '#e8ece9'))
            bsdf.inputs['Base Color'].default_value = (*rgb, 1.0)
            bsdf.inputs['Roughness'].default_value = 0.95
        floor_obj.data.materials.append(mat)

    return created_lights, area_light_count


def configure_cycles(scene, job, backend):
    scene.render.engine = 'CYCLES'
    scene.render.use_persistent_data = True
    scene.cycles.device = 'CPU' if backend == 'CPU' else 'GPU'
    samples = max(1, int(job.get('samples', 64)))
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    default_thresh = 0.025 if samples <= 32 else 0.018
    scene.cycles.adaptive_threshold = float(job.get('adaptiveThreshold', default_thresh))
    scene.cycles.use_animated_seed = bool(job.get('animatedSeed', False))

    bounces = max(1, min(16, int(job.get('bounces', 8))))
    scene.cycles.max_bounces = bounces
    scene.cycles.diffuse_bounces = min(bounces, 4)
    scene.cycles.glossy_bounces = min(bounces, 4)
    scene.cycles.transmission_bounces = max(6, bounces)
    scene.cycles.transparent_max_bounces = max(8, bounces)
    scene.cycles.volume_bounces = 0
    if hasattr(scene.cycles, 'min_light_bounces'):
        scene.cycles.min_light_bounces = min(2, bounces)
    if hasattr(scene.cycles, 'min_transparent_bounces'):
        scene.cycles.min_transparent_bounces = min(2, bounces)
    if hasattr(scene.cycles, 'caustics_reflective'):
        scene.cycles.caustics_reflective = False
    if hasattr(scene.cycles, 'caustics_refractive'):
        scene.cycles.caustics_refractive = False
    if hasattr(scene.cycles, 'blur_glossy'):
        scene.cycles.blur_glossy = 1.0
    if bool(job.get('fastGi', False)) and hasattr(scene.cycles, 'use_fast_gi'):
        scene.cycles.use_fast_gi = True
        if hasattr(scene.cycles, 'ao_bounces_render'):
            scene.cycles.ao_bounces_render = 2
        if hasattr(scene.cycles, 'ao_bounces'):
            scene.cycles.ao_bounces = 2
    scene.cycles.sample_clamp_indirect = 10.0

    denoise = bool(job.get('denoise', True))
    denoiser_mode = str(job.get('denoiser', 'oidn-accurate')).lower()
    active_denoiser = 'NONE'
    scene.cycles.use_denoising = denoise
    if denoise:
        want_optix = denoiser_mode == 'optix' and backend == 'OPTIX'
        if want_optix:
            try:
                scene.cycles.denoiser = 'OPTIX'
                active_denoiser = 'OPTIX'
            except Exception:
                want_optix = False
        if not want_optix:
            try:
                scene.cycles.denoiser = 'OPENIMAGEDENOISE'
                active_denoiser = 'OIDN'
            except Exception:
                pass
            if hasattr(scene.cycles, 'denoising_prefilter'):
                prefilter = 'FAST' if denoiser_mode == 'oidn-fast' else 'ACCURATE'
                try:
                    scene.cycles.denoising_prefilter = prefilter
                    active_denoiser = f'OIDN-{prefilter}'
                except Exception:
                    pass
            if hasattr(scene.cycles, 'denoising_use_gpu'):
                scene.cycles.denoising_use_gpu = backend != 'CPU'
        try:
            scene.cycles.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
        except Exception:
            pass

    # Color management matching Nivo's filmic / AgX tone mapping + linear exposure
    exposure = max(1e-4, float(job.get('exposure', 1.0)))
    scene.view_settings.exposure = math.log2(exposure)
    scene.view_settings.gamma = 1.0
    chosen_vt = 'Standard'
    for candidate in ['AgX', 'Filmic', 'Standard']:
        try:
            scene.view_settings.view_transform = candidate
            chosen_vt = candidate
            break
        except Exception:
            continue
    if chosen_vt == 'AgX' and bool(job.get('agxContrast', True)):
        for look_candidate in ['AgX - Medium High Contrast', 'AgX - Base Contrast', 'None']:
            try:
                scene.view_settings.look = look_candidate
                break
            except Exception:
                continue

    if hasattr(scene.render, 'motion_blur_shutter'):
        scene.render.motion_blur_shutter = (
            float(job.get('motionBlurShutter', 0.4)) * scene.render.fps / float(job.get('fps', 30))
        )
    if hasattr(scene.render, 'motion_blur_position'):
        try:
            scene.render.motion_blur_position = 'CENTER'
        except Exception:
            pass
    scene.render.use_motion_blur = False

    scene.render.resolution_x = int(job['width'])
    scene.render.resolution_y = int(job['height'])
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.image_settings.color_depth = '8'
    return active_denoiser


def write_preview_jpeg(src_png, dst_jpg, max_width=960):
    img = bpy.data.images.load(src_png, check_existing=False)
    try:
        w, h = img.size[0], img.size[1]
        if w > max_width and w > 0:
            scale = max_width / float(w)
            img.scale(max(2, int(round(w * scale))), max(2, int(round(h * scale))))
        scene = bpy.context.scene
        prev_fmt = scene.render.image_settings.file_format
        prev_qual = scene.render.image_settings.quality
        try:
            scene.render.image_settings.file_format = 'JPEG'
            scene.render.image_settings.quality = 82
            tmp = dst_jpg + '.tmp.jpg'
            img.save_render(tmp, scene=scene)
            os.replace(tmp, dst_jpg)
        finally:
            scene.render.image_settings.file_format = prev_fmt
            scene.render.image_settings.quality = prev_qual
    finally:
        bpy.data.images.remove(img)


def encode_mp4_via_blender(job_dir, frame_paths, width, height, fps, out_mp4):
    # Create an isolated fresh scene for clean VSE FFmpeg encoding.
    enc_scene = bpy.data.scenes.new('NivoEncode')
    enc_scene.render.resolution_x = width
    enc_scene.render.resolution_y = height
    enc_scene.render.resolution_percentage = 100
    # Blender stores the playback rate as an integer divided by fps_base.
    rate = Fraction(str(fps)).limit_denominator(min(1000000, int(32767 / fps)))
    enc_scene.render.fps = rate.numerator
    enc_scene.render.fps_base = rate.denominator
    enc_scene.frame_start = 1
    enc_scene.frame_end = len(frame_paths)

    # Raw/Standard view transform so already-tonemapped sRGB PNGs aren't double-tonemapped!
    for vt in ['Standard', 'Raw']:
        try:
            enc_scene.view_settings.view_transform = vt
            break
        except Exception:
            continue
    enc_scene.view_settings.exposure = 0.0
    enc_scene.view_settings.gamma = 1.0

    # Prepare contiguous frame directory using hardlinks (instant, zero extra disk space)
    seq_dir = Path(job_dir) / 'seq'
    seq_dir.mkdir(exist_ok=True)
    for idx, src in enumerate(frame_paths):
        dst = seq_dir / f'frame-{idx:06d}.png'
        if dst.exists():
            dst.unlink()
        try:
            os.link(src, dst)
        except OSError:
            shutil.copy2(src, dst)

    enc_scene.sequence_editor_create()
    seq_files = [{'name': f'frame-{idx:06d}.png'} for idx in range(len(frame_paths))]
    strips_api = (
        enc_scene.sequence_editor.strips
        if hasattr(enc_scene.sequence_editor, 'strips')
        else enc_scene.sequence_editor.sequences
    )
    strip = strips_api.new_image(
        name='NivoFrames',
        filepath=str(seq_dir / 'frame-000000.png'),
        channel=1,
        frame_start=1,
    )
    for item in seq_files[1:]:
        strip.elements.append(item['name'])

    if hasattr(enc_scene.render.image_settings, 'media_type'):
        enc_scene.render.image_settings.media_type = 'VIDEO'
    enc_scene.render.image_settings.file_format = 'FFMPEG'
    enc_scene.render.ffmpeg.format = 'MPEG4'
    enc_scene.render.ffmpeg.codec = 'H264'
    enc_scene.render.ffmpeg.constant_rate_factor = 'HIGH'
    enc_scene.render.ffmpeg.ffmpeg_preset = 'GOOD'
    enc_scene.render.ffmpeg.audio_codec = 'NONE'
    enc_scene.render.filepath = str(out_mp4)
    enc_scene.render.use_file_extension = False

    # Blender 5.0 reads animation frame_start/frame_end from the active window scene.
    prev_scene = bpy.context.window.scene if bpy.context.window else bpy.context.scene
    try:
        if bpy.context.window:
            bpy.context.window.scene = enc_scene
        bpy.ops.render.render(animation=True, scene=enc_scene.name)
    finally:
        if bpy.context.window and prev_scene:
            bpy.context.window.scene = prev_scene
        bpy.data.scenes.remove(enc_scene)


def pack_png_zip(frame_paths, job, out_zip):
    frames = job.get('frames', [])
    with zipfile.ZipFile(out_zip, 'w', compression=zipfile.ZIP_STORED) as zf:
        for idx, src in enumerate(frame_paths):
            custom_name = (
                frames[idx].get('filename')
                if idx < len(frames) and isinstance(frames[idx], dict)
                else None
            )
            arcname = str(custom_name) if custom_name else f'frame-{idx:06d}.png'
            zf.write(src, arcname=arcname)
        manifest = {
            'format': 'nivo-animation-frames-v1',
            'renderer': 'blender-cycles-gpu',
            'fps': job.get('fps', 30),
            'width': job['width'],
            'height': job['height'],
            'framesWritten': len(frame_paths),
            'complete': True,
        }
        zf.writestr('render.json', json.dumps(manifest, indent=2))


def run_job(job_dir):
    job_path = Path(job_dir) / 'job.json'
    frames_dir = Path(job_dir) / 'frames'
    frames_dir.mkdir(exist_ok=True)
    preview_jpg = str(Path(job_dir) / 'preview.jpg')

    with open(job_path, 'r', encoding='utf-8') as f:
        job = json.load(f)

    glb_path = Path(job.get('glbPath') or (Path(job_dir) / 'scene.glb'))

    # Clear default startup cube/light/camera
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    fps = float(job.get('fps', 30))
    if not math.isfinite(fps) or not 1e-6 <= fps <= 32767:
        raise ValueError('Virheellinen kuvataajuus.')
    # Import animation keys on a whole-number timeline and sample in seconds.
    # Keeping this rate bounded also keeps hour-long clips in Blender's frame range.
    timeline_fps = max(1, min(60, round(fps)))
    scene.render.fps = timeline_fps
    scene.render.fps_base = 1.0
    half_frame = 0.5 * timeline_fps / fps

    emit('NIVO_PROGRESS', {
        'stage': 'preparing',
        'message': 'Alustetaan näytönohjainta ja tuodaan 3D-mallia',
        'frame': 0,
        'totalFrames': len(job['frames']),
        'computedFrames': 0,
        'reusedFrames': 0,
    })

    backend, device, _ = detect_gpu_backend(job.get('preferredBackend'))
    active_denoiser = configure_cycles(scene, job, backend)

    # Import GLB (geometry, PBR materials, textures, emissives, and object animations)
    scene.frame_start = 0
    bpy.ops.import_scene.gltf(filepath=str(glb_path))

    arch_glass_count = 0
    if bool(job.get('archGlass', True)):
        arch_glass_count = upgrade_architectural_glass()

    bevel_mm = float(job.get('bevelMm', 0.0) or 0.0)
    bevel_count = apply_micro_bevel(bevel_mm) if bevel_mm > 0.0 else 0

    lighting = job.get('lighting', {})
    led_isolated_count = isolate_analytic_led_meshes(lighting.get('analyticEmitterBodyIds'))

    if lighting.get('shadows', True) is False:
        for obj in bpy.data.objects:
            if obj.type == 'MESH' and obj.name != 'NivoStudioFloor':
                obj.visible_shadow = False

    bloom_active = setup_compositor_bloom(
        scene,
        bool(job.get('bloom', True)),
        look=str(job.get('look', 'standard')),
        look_strength=job.get('lookStrength', 0.5),
    )

    # Build exact Nivo lighting & studio environment (or physical Nishita sky)
    sky_active = setup_world(
        scene,
        lighting,
        job.get('hdriPath'),
        physical_sky=bool(job.get('physicalSky', False)),
    )
    dynamic_lights, area_light_count = setup_lights_and_floor(scene, lighting)

    # Create Nivo camera (36 mm film gate matching Three.js setCameraLens)
    cam_data = bpy.data.cameras.new('NivoCamera')
    cam_data.sensor_width = 36.0
    cam_data.sensor_height = 36.0
    cam_data.sensor_fit = 'AUTO'
    cam_data.clip_start = 0.01
    cam_data.clip_end = 10000.0
    cam_obj = bpy.data.objects.new('NivoCamera', cam_data)
    cam_obj.rotation_mode = 'QUATERNION'
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    use_motion_blur = bool(job.get('motionBlur', False))
    use_dof = bool(job.get('dof', False))
    dof_fstop = max(1.0, min(32.0, float(job.get('dofFstop', 4.0))))
    vertical_shift = bool(job.get('verticalShift', False))
    base_samples = max(1, int(job.get('samples', 64)))
    res_x = int(job['width'])
    res_y = int(job['height'])

    frames = job['frames']
    total_frames = len(frames)
    unique_count = sum(1 for fr in frames if fr.get('reuseOf') is None)
    rendered_paths = [None] * total_frames
    computed_frames = 0
    reused_frames = 0
    ewma_sec = None
    alpha = 0.35
    job_start = time.perf_counter()
    last_preview_time = 0.0

    # Track animated body nodes by custom property or name if spotlights need moving transforms
    finish_marker = Path(job_dir) / 'finish-requested'
    for idx, fr in enumerate(frames):
        if idx and finish_marker.exists():
            break
        reuse_of = fr.get('reuseOf')
        if reuse_of is not None and rendered_paths[reuse_of]:
            rendered_paths[idx] = rendered_paths[reuse_of]
            reused_frames += 1
            remaining_unique = max(0, unique_count - computed_frames)
            rem_sec = (remaining_unique * ewma_sec) if ewma_sec is not None else None
            emit('NIVO_PROGRESS', {
                'stage': 'rendering',
                'message': f'Pysähdysruutu {idx + 1} / {total_frames} käytetään uudelleen',
                'frame': idx + 1,
                'totalFrames': total_frames,
                'computedFrames': computed_frames,
                'reusedFrames': reused_frames,
                'remainingSeconds': rem_sec,
                'previewUpdated': False,
            })
            continue

        # Advance GLB object animations to exact timestamp
        t = float(fr['time'])
        exact_frame = t * timeline_fps
        whole = int(math.floor(exact_frame))
        sub = exact_frame - whole

        # Update camera pose (Nivo mm -> Blender m, Z-up)
        pos = Vector(fr['camera']['position']) * 0.001
        tgt = Vector(fr['camera']['target']) * 0.001
        lens = float(fr['camera']['focalLength'])
        cam_data.lens = lens
        quat, shift_y = camera_pose(pos, tgt, lens, cam_data.sensor_width, res_x, res_y, vertical_shift)
        cam_data.shift_y = shift_y

        # Optional per-frame sample count (e.g. lower samples during motion, higher on holds)
        frame_samples = int(fr.get('samples') or base_samples)
        scene.cycles.samples = max(1, frame_samples)

        if use_dof:
            cam_data.dof.use_dof = True
            cam_data.dof.focus_distance = max(0.05, (tgt - pos).length)
            cam_data.dof.aperture_fstop = dof_fstop
        else:
            cam_data.dof.use_dof = False

        prev_cam = fr.get('prevCamera') if use_motion_blur else None
        next_cam = fr.get('nextCamera') if use_motion_blur else None
        cam_obj.animation_data_clear()
        if prev_cam and next_cam:
            p_prev = Vector(prev_cam['position']) * 0.001
            q_prev, _ = camera_pose(
                p_prev,
                Vector(prev_cam['target']) * 0.001,
                float(prev_cam.get('focalLength', lens)),
                cam_data.sensor_width,
                res_x,
                res_y,
                vertical_shift,
            )
            if q_prev.dot(quat) < 0.0:
                q_prev.negate()
            p_next = Vector(next_cam['position']) * 0.001
            q_next, _ = camera_pose(
                p_next,
                Vector(next_cam['target']) * 0.001,
                float(next_cam.get('focalLength', lens)),
                cam_data.sensor_width,
                res_x,
                res_y,
                vertical_shift,
            )
            if q_next.dot(quat) < 0.0:
                q_next.negate()

            cam_obj.location = p_prev
            cam_obj.rotation_quaternion = q_prev
            cam_obj.keyframe_insert(data_path='location', frame=exact_frame - half_frame)
            cam_obj.keyframe_insert(data_path='rotation_quaternion', frame=exact_frame - half_frame)

            cam_obj.location = pos
            cam_obj.rotation_quaternion = quat
            cam_obj.keyframe_insert(data_path='location', frame=exact_frame)
            cam_obj.keyframe_insert(data_path='rotation_quaternion', frame=exact_frame)

            cam_obj.location = p_next
            cam_obj.rotation_quaternion = q_next
            cam_obj.keyframe_insert(data_path='location', frame=exact_frame + half_frame)
            cam_obj.keyframe_insert(data_path='rotation_quaternion', frame=exact_frame + half_frame)
            scene.render.use_motion_blur = True
        else:
            # Keep motion blur active when animated objects move even with a stationary camera.
            scene.render.use_motion_blur = bool(use_motion_blur and fr.get('moving'))
            cam_obj.location = pos
            cam_obj.rotation_quaternion = quat

        scene.frame_set(whole, subframe=sub)

        # Update any animated part-attached spotlights and analytic LED area lights
        light_mats = fr.get('lightMatrices') or {}
        for lid, linfo in dynamic_lights.items():
            bid = linfo.get('bodyId')
            if 'baseDir' not in linfo and bid not in light_mats:
                linfo['object'].location = linfo['basePos']
            if bid and bid in light_mats:
                # 4x4 column-major matrix from Three.js (translation in mm -> m)
                m = light_mats[bid]
                mat = Matrix((
                    (m[0], m[4], m[8], m[12] * 0.001),
                    (m[1], m[5], m[9], m[13] * 0.001),
                    (m[2], m[6], m[10], m[14] * 0.001),
                    (m[3], m[7], m[11], m[15]),
                ))
                wpos = mat @ linfo['basePos']
                if 'baseDir' not in linfo:
                    linfo['object'].location = wpos
                    continue
                rot3 = mat.to_3x3()
                wdir = (rot3 @ linfo['baseDir']).normalized()
                wup = (rot3 @ linfo['baseUp']).normalized() if linfo.get('baseUp') is not None else None
                orient_light(linfo['object'], wpos, wpos + wdir, wup)

        out_png = str(frames_dir / f'frame-{idx:06d}.png')
        scene.render.filepath = out_png
        t0 = time.perf_counter()
        bpy.ops.render.render(write_still=True)
        dt = time.perf_counter() - t0

        rendered_paths[idx] = out_png
        computed_frames += 1

        # Update adaptive EWMA ETA (replace cold frame 0 once frame 1 completes)
        if ewma_sec is None or computed_frames == 2:
            ewma_sec = dt
        else:
            ewma_sec = ewma_sec * (1.0 - alpha) + dt * alpha

        now_preview = time.perf_counter()
        if computed_frames == 1 or computed_frames == unique_count or (now_preview - last_preview_time) >= 4.0:
            try:
                write_preview_jpeg(out_png, preview_jpg)
                preview_ok = True
                last_preview_time = now_preview
            except Exception:
                preview_ok = False
        else:
            preview_ok = False

        remaining_unique = max(0, unique_count - computed_frames)
        rem_sec = remaining_unique * ewma_sec
        emit('NIVO_PROGRESS', {
            'stage': 'rendering',
            'message': f'RTX/GPU ({backend}) · ruutu {idx + 1} / {total_frames} ({dt:.1f} s)',
            'frame': idx + 1,
            'totalFrames': total_frames,
            'computedFrames': computed_frames,
            'reusedFrames': reused_frames,
            'lastFrameSeconds': dt,
            'remainingSeconds': rem_sec,
            'previewUpdated': preview_ok,
        })

    written = computed_frames + reused_frames
    rendered_paths = rendered_paths[:written]
    fmt = 'mp4' if written < total_frames else job.get('format', 'mp4')
    safe_name = str(job.get('name') or 'nivo-animation')
    if fmt == 'mp4':
        emit('NIVO_PROGRESS', {
            'stage': 'encoding',
            'message': 'Pakataan H.264 MP4 -videota',
            'frame': written,
            'totalFrames': total_frames,
            'computedFrames': computed_frames,
            'reusedFrames': reused_frames,
            'remainingSeconds': 2,
            'previewUpdated': False,
        })
        out_mp4 = str(Path(job_dir) / f'{safe_name}.mp4')
        encode_mp4_via_blender(
            job_dir,
            rendered_paths,
            int(job['width']),
            int(job['height']),
            fps,
            out_mp4,
        )
        result_path = out_mp4
        mime = 'video/mp4'
        filename = f'{safe_name}.mp4'
    elif total_frames == 1:
        result_path = rendered_paths[0]
        mime = 'image/png'
        filename = f'{safe_name}.png'
    else:
        emit('NIVO_PROGRESS', {
            'stage': 'encoding',
            'message': 'Pakataan häviötöntä PNG-kuvasarjaa',
            'frame': written,
            'totalFrames': total_frames,
            'computedFrames': computed_frames,
            'reusedFrames': reused_frames,
            'remainingSeconds': 2,
            'previewUpdated': False,
        })
        out_zip = str(Path(job_dir) / f'{safe_name}-png.zip')
        pack_png_zip(rendered_paths, job, out_zip)
        result_path = out_zip
        mime = 'application/zip'
        filename = f'{safe_name}-png.zip'

    total_elapsed = time.perf_counter() - job_start
    emit('NIVO_DONE', {
        'framesWritten': written,
        'resultPath': result_path,
        'mime': mime,
        'filename': filename,
        'computedFrames': computed_frames,
        'reusedFrames': reused_frames,
        'diagnostics': {
            'backend': f'Cycles-{backend}',
            'device': device,
            'blenderVersion': '.'.join(str(v) for v in bpy.app.version),
            'width': int(job['width']),
            'height': int(job['height']),
            'samples': int(job.get('samples', 128)),
            'bounces': int(job.get('bounces', 8)),
            'denoiser': active_denoiser,
            'archGlassMaterials': arch_glass_count,
            'microBevelMaterials': bevel_count,
            'bevelMm': bevel_mm,
            'analyticAreaLights': area_light_count,
            'isolatedLedMaterials': led_isolated_count,
            'physicalSky': sky_active,
            'verticalShift': vertical_shift,
            'bloom': bloom_active,
            'fastGi': bool(job.get('fastGi', False)),
            'motionBlur': use_motion_blur,
            'dof': use_dof,
            'agxLook': scene.view_settings.look,
            'totalFrames': total_frames,
            'computedFrames': computed_frames,
            'reusedFrames': reused_frames,
            'elapsedSeconds': total_elapsed,
            'averageComputedFrameSeconds': total_elapsed / max(1, computed_frames),
        },
    })


def main():
    args = parse_args()
    if args.get('probe'):
        backend, device, devices = detect_gpu_backend()
        emit('NIVO_PROBE', {
            'blenderVersion': '.'.join(str(v) for v in bpy.app.version),
            'backend': backend,
            'device': device,
            'devices': devices,
        })
        return
    if args.get('job'):
        try:
            run_job(args['job'])
        except Exception as exc:
            emit('NIVO_ERROR', f'{exc}\n{traceback.format_exc()}')
            sys.exit(1)
        return
    emit('NIVO_ERROR', 'Puuttuva --probe tai --job -parametri.')
    sys.exit(1)


if __name__ == '__main__':
    main()
