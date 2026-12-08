"""Prepare the KrAZ-250 dump truck for the ReBuild landing page.
Removes cockpit interior details and licence plates, joins static parts,
creates pivots for the dump bed, hydraulic cylinder and wheels, downsizes
textures to 1024 px and exports a Draco-compressed GLB."""
import bpy, sys, mathutils
out = sys.argv[sys.argv.index('--') + 1]
D = bpy.data

REMOVE = ['accumulator_charge_arrow','barometer_arrow_1','barometer_arrow_2','brake_pedal','clutch_pedal',
  'dashboard','fuel_level_arrow','gas_pedal','gear_shifter','interior','lamps_1','lamps_2','navigator',
  'oil_level_arrow','parking_brake_handle','phone','phone_binding','radio_player','speedometer_arrow',
  'starter_key','steering_wheel','tahometer_arrow','timer','water_temprature_arrow','flags',
  'left_sunshield','right_sunshield','left_vent_cap','right_vent_cap','left_window_opener',
  'right_window_opener','front_license_plate','rear_license_plate'] + [f'button{s}' for s in ['','.001','.002','.003','.004','.005','.006','.007','.008']]
for n in REMOVE:
    if n in D.objects: D.objects.remove(D.objects[n])
for o in list(D.objects):
    if o.type != 'MESH': D.objects.remove(o)

def select(names):
    bpy.ops.object.select_all(action='DESELECT')
    for n in names: D.objects[n].select_set(True)
    bpy.context.view_layer.objects.active = D.objects[names[0]]

def join(names, new):
    select(names); bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = new; return o

def set_origin(o, point):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.context.scene.cursor.location = point
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')

# apply all transforms so pivots are explicit
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

wheels = {}
for side, x in (('L', 1), ('R', -1)):
    for pos in ('front', 'middle', 'rear'):
        s = 'left' if side == 'L' else 'right'
        w = join([f'{s}_{pos}_tire', f'{s}_{pos}_rim'], f'wheel_{pos}_{side}')
        bb = [w.matrix_world @ mathutils.Vector(c) for c in w.bound_box]
        center = sum(bb, mathutils.Vector()) / 8
        set_origin(w, center); wheels[w.name] = w

bed = D.objects['body']; bed.name = 'bed'
pist = join(['pistons_1', 'pistons_2'], 'piston')
HINGE = mathutils.Vector((0, 6.35, 3.35))
PISTON_BASE = mathutils.Vector((0, 1.38, 3.12))
set_origin(bed, HINGE)
set_origin(pist, PISTON_BASE)

static = [o.name for o in D.objects if o.type == 'MESH' and o.name not in ('bed', 'piston') and not o.name.startswith('wheel_')]
chassis = join(static, 'chassis')
set_origin(chassis, mathutils.Vector((0, 0, 0)))

# shrink textures
for img in D.images:
    if img.size[0] > 1024:
        img.scale(1024, int(1024 * img.size[1] / img.size[0]))

root = D.objects.new('truck', None); bpy.context.scene.collection.objects.link(root)
for o in D.objects:
    if o.type == 'MESH': o.parent = root

print('FACES', sum(len(o.data.polygons) for o in D.objects if o.type == 'MESH'))
print('OBJECTS', [o.name for o in D.objects])
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_apply=True,
  export_image_format='WEBP', export_image_quality=78, export_draco_mesh_compression_enable=True,
  export_draco_mesh_compression_level=7, export_materials='EXPORT', export_cameras=False, export_lights=False,
  export_animations=False)
