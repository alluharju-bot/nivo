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


def setup_world(scene, lighting, hdri_path):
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

    if hdri_path and os.path.isfile(hdri_path):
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
    else:
        bg_env.inputs['Color'].default_value = (*bg_rgb, 1.0)

    nt.links.new(lp.outputs['Is Camera Ray'], mix.inputs['Fac'])
    nt.links.new(bg_env.outputs['Background'], mix.inputs[1])
    nt.links.new(bg_cam.outputs['Background'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])


def orient_light(obj, position, target):
    pos = Vector(position)
    tgt = Vector(target)
    obj.location = pos
    direction = (tgt - pos)
    if direction.length < 1e-6:
        direction = Vector((0.0, 0.0, -1.0))
    else:
        direction.normalize()
    quat = direction.to_track_quat('-Z', 'Y')
    if obj.rotation_mode == 'QUATERNION':
        obj.rotation_quaternion = quat
    else:
        obj.rotation_euler = quat.to_euler()


def camera_quat(position, target):
    pos = Vector(position)
    tgt = Vector(target)
    direction = tgt - pos
    if direction.length < 1e-6:
        direction = Vector((0.0, 0.0, -1.0))
    else:
        direction.normalize()
    return direction.to_track_quat('-Z', 'Y')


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


def setup_compositor_bloom(scene, enabled):
    if not enabled:
        if hasattr(scene, 'compositing_node_group'):
            scene.compositing_node_group = None
        return False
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
            ('Threshold', 1.8),
            ('Strength', 0.22),
            ('Size', 0.6),
            ('Smoothness', 0.2),
        ]:
            if name in gl.inputs:
                try:
                    gl.inputs[name].default_value = val
                except Exception:
                    pass
        nt.links.new(rl.outputs['Image'], gl.inputs['Image'])
        nt.links.new(gl.outputs['Image'], go.inputs['Image'])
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
            gl.mix = -0.78
        if hasattr(gl, 'threshold'):
            gl.threshold = 1.8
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

    # 3. Part spotlights (Nivo surface LEDs are already imported as emissive meshes in GLB)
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
            'bodyId': spot.get('bodyId'),
        }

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

    return created_lights


def configure_cycles(scene, job, backend):
    scene.render.engine = 'CYCLES'
    scene.render.use_persistent_data = True
    scene.cycles.device = 'CPU' if backend == 'CPU' else 'GPU'
    samples = max(1, int(job.get('samples', 64)))
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    default_thresh = 0.025 if samples <= 32 else 0.018
    scene.cycles.adaptive_threshold = float(job.get('adaptiveThreshold', default_thresh))
    scene.cycles.use_animated_seed = False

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
    scene.cycles.use_denoising = denoise
    if denoise:
        try:
            scene.cycles.denoiser = 'OPENIMAGEDENOISE'
        except Exception:
            pass
        try:
            scene.cycles.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
        except Exception:
            pass
        if hasattr(scene.cycles, 'denoising_prefilter'):
            try:
                scene.cycles.denoising_prefilter = 'FAST'
            except Exception:
                pass
        if hasattr(scene.cycles, 'denoising_use_gpu'):
            scene.cycles.denoising_use_gpu = backend != 'CPU'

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
        scene.render.motion_blur_shutter = float(job.get('motionBlurShutter', 0.4))
    if hasattr(scene.render, 'motion_blur_position'):
        try:
            scene.render.motion_blur_position = 'CENTER'
        except Exception:
            pass
    scene.render.use_motion_blur = False

    scene.render.resolution_x = int(job['width'])
    scene.render.resolution_y = int(job['height'])
    scene.render.resolution_percentage = 100
    scene.render.fps = int(job.get('fps', 30))
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.image_settings.color_depth = '8'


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
    enc_scene.render.fps = fps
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
    with zipfile.ZipFile(out_zip, 'w', compression=zipfile.ZIP_STORED) as zf:
        for idx, src in enumerate(frame_paths):
            zf.write(src, arcname=f'frame-{idx:06d}.png')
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
    fps = int(job.get('fps', 30))
    scene.render.fps = fps

    emit('NIVO_PROGRESS', {
        'stage': 'preparing',
        'message': 'Alustetaan näytönohjainta ja tuodaan 3D-mallia',
        'frame': 0,
        'totalFrames': len(job['frames']),
        'computedFrames': 0,
        'reusedFrames': 0,
    })

    backend, device, _ = detect_gpu_backend(job.get('preferredBackend'))
    configure_cycles(scene, job, backend)

    # Import GLB (geometry, PBR materials, textures, emissives, and object animations)
    scene.frame_start = 0
    bpy.ops.import_scene.gltf(filepath=str(glb_path))

    arch_glass_count = 0
    if bool(job.get('archGlass', True)):
        arch_glass_count = upgrade_architectural_glass()

    bloom_active = setup_compositor_bloom(scene, bool(job.get('bloom', True)))

    # Build exact Nivo lighting & studio environment
    lighting = job.get('lighting', {})
    setup_world(scene, lighting, job.get('hdriPath'))
    spot_lights = setup_lights_and_floor(scene, lighting)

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
    for idx, fr in enumerate(frames):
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
        exact_frame = t * fps
        whole = int(math.floor(exact_frame))
        sub = exact_frame - whole

        # Update camera pose (Nivo mm -> Blender m, Z-up)
        pos = Vector(fr['camera']['position']) * 0.001
        tgt = Vector(fr['camera']['target']) * 0.001
        quat = camera_quat(pos, tgt)
        cam_data.lens = float(fr['camera']['focalLength'])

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
            q_prev = camera_quat(p_prev, Vector(prev_cam['target']) * 0.001)
            if q_prev.dot(quat) < 0.0:
                q_prev.negate()
            p_next = Vector(next_cam['position']) * 0.001
            q_next = camera_quat(p_next, Vector(next_cam['target']) * 0.001)
            if q_next.dot(quat) < 0.0:
                q_next.negate()

            cam_obj.location = p_prev
            cam_obj.rotation_quaternion = q_prev
            cam_obj.keyframe_insert(data_path='location', frame=exact_frame - 0.5)
            cam_obj.keyframe_insert(data_path='rotation_quaternion', frame=exact_frame - 0.5)

            cam_obj.location = pos
            cam_obj.rotation_quaternion = quat
            cam_obj.keyframe_insert(data_path='location', frame=exact_frame)
            cam_obj.keyframe_insert(data_path='rotation_quaternion', frame=exact_frame)

            cam_obj.location = p_next
            cam_obj.rotation_quaternion = q_next
            cam_obj.keyframe_insert(data_path='location', frame=exact_frame + 0.5)
            cam_obj.keyframe_insert(data_path='rotation_quaternion', frame=exact_frame + 0.5)
            scene.render.use_motion_blur = True
        else:
            scene.render.use_motion_blur = False
            cam_obj.location = pos
            cam_obj.rotation_quaternion = quat

        scene.frame_set(whole, subframe=sub)

        # Update any animated part-attached spotlights
        light_mats = fr.get('lightMatrices') or {}
        for lid, linfo in spot_lights.items():
            bid = linfo.get('bodyId')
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
                wdir = (mat.to_3x3() @ linfo['baseDir']).normalized()
                orient_light(linfo['object'], wpos, wpos + wdir)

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

    fmt = job.get('format', 'mp4')
    safe_name = str(job.get('name') or 'nivo-animation')
    if fmt == 'mp4' and total_frames > 1:
        emit('NIVO_PROGRESS', {
            'stage': 'encoding',
            'message': 'Pakataan H.264 MP4 -videota',
            'frame': total_frames,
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
            'frame': total_frames,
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
            'archGlassMaterials': arch_glass_count,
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
