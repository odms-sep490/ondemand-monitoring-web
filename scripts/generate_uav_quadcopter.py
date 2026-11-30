"""Generate a lightweight, PBR low-poly industrial quadcopter GLB for Mission Tracking Card.

Produces `ondemand-monitoring-web/public/models/uav-quadcopter.glb` with:
- 4 independently separated, origin-centered propeller meshes: Prop_FL, Prop_FR, Prop_RL, Prop_RR
- 4 navigation LED meshes: NavLED_FL, NavLED_FR, NavLED_RL, NavLED_RR
- Carbon-gray chassis, battery pack, optical camera gimbal, tubular arms, motor bells, landing skids
"""
import math
import os
import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def make_mat(name, color, metallic=0.2, roughness=0.45, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


mat_body = make_mat("UAV_Body", (0.12, 0.16, 0.23), metallic=0.35, roughness=0.38)
mat_shell = make_mat("UAV_Shell", (0.90, 0.94, 0.98), metallic=0.15, roughness=0.28)
mat_accent = make_mat("UAV_Accent", (0.08, 0.40, 0.91), metallic=0.25, roughness=0.32)
mat_metal = make_mat("UAV_Metal", (0.30, 0.36, 0.44), metallic=0.82, roughness=0.28)
mat_lens = make_mat("UAV_Lens", (0.04, 0.08, 0.14), metallic=0.90, roughness=0.08)
mat_prop = make_mat("UAV_Propeller", (0.16, 0.20, 0.27), metallic=0.25, roughness=0.35)
mat_led_front = make_mat("UAV_LED_Front", (0.06, 0.78, 0.55), metallic=0.1, roughness=0.2, emission=(0.06, 0.85, 0.55), emission_strength=1.5)
mat_led_rear = make_mat("UAV_LED_Rear", (0.95, 0.35, 0.25), metallic=0.1, roughness=0.2, emission=(0.95, 0.30, 0.20), emission_strength=1.5)

root = bpy.data.objects.new("UAV_Quadcopter", None)
scene.collection.objects.link(root)


def add_box(name, size, loc, rot=(0, 0, 0), mat=mat_body, bevel=0.02):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0:
        mod = obj.modifiers.new(name="Bevel", type="BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.materials.append(mat)
    obj.parent = root
    return obj


def add_cyl(name, radius, depth, loc, rot=(0, 0, 0), vertices=18, mat=mat_metal):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    obj.parent = root
    return obj


# Base height so landing skids rest cleanly at Z = 0 (Blender Z-up -> Three.js Y-up)
Z_BASE = 0.28

# Central fuselage + top white canopy + blue accent stripe + battery bay
add_box("Chassis_Core", (0.62, 0.78, 0.16), (0, 0, Z_BASE), mat=mat_body, bevel=0.03)
add_box("Canopy_Top", (0.50, 0.64, 0.10), (0, 0.02, Z_BASE + 0.10), mat=mat_shell, bevel=0.035)
add_box("Accent_Stripe", (0.52, 0.12, 0.04), (0, 0.16, Z_BASE + 0.14), mat=mat_accent, bevel=0.01)
add_box("Battery_Pack", (0.34, 0.42, 0.09), (0, -0.06, Z_BASE - 0.09), mat=mat_body, bevel=0.02)

# Front optical gimbal & camera housing (facing +Y in Blender)
add_box("Gimbal_Mount", (0.14, 0.14, 0.08), (0, 0.34, Z_BASE - 0.11), mat=mat_metal, bevel=0.015)
bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.085, location=(0, 0.39, Z_BASE - 0.15))
cam = bpy.context.active_object
cam.name = "Gimbal_Camera"
cam.data.materials.append(mat_body)
cam.parent = root
add_cyl("Camera_Lens", 0.05, 0.05, (0, 0.45, Z_BASE - 0.15), rot=(math.radians(90), 0, 0), vertices=16, mat=mat_lens)

# Landing skids (left & right, resting at Z = 0.02)
for side, sx in (("L", -0.30), ("R", 0.30)):
    add_cyl(f"Skid_Rail_{side}", 0.02, 0.72, (sx, 0, 0.02), rot=(math.radians(90), 0, 0), vertices=12, mat=mat_body)
    for leg_name, ly in (("F", 0.18), ("R", -0.18)):
        add_cyl(
            f"Skid_Leg_{side}_{leg_name}",
            0.016,
            0.27,
            (sx * 0.85, ly, 0.14),
            rot=(0, math.radians(-18 if sx > 0 else 18), 0),
            vertices=10,
            mat=mat_body,
        )

# 4 diagonal arms, motor bells, LEDs, and independently centered Propellers
ARM_POSITIONS = [
    ("FL", -0.68, 0.64, True),
    ("FR", 0.68, 0.64, True),
    ("RL", -0.68, -0.64, False),
    ("RR", 0.68, -0.64, False),
]

for tag, mx, my, is_front in ARM_POSITIONS:
    # Arm tube from center to motor
    vec = Vector((mx, my, 0.0))
    length = vec.length
    angle_z = math.atan2(my, mx)
    add_box(
        f"Arm_{tag}",
        (length * 0.88, 0.065, 0.048),
        (mx * 0.5, my * 0.5, Z_BASE + 0.01),
        rot=(0, 0, angle_z),
        mat=mat_body,
        bevel=0.012,
    )
    # Motor bell
    add_cyl(f"Motor_{tag}", 0.085, 0.11, (mx, my, Z_BASE + 0.055), vertices=18, mat=mat_metal)
    # Navigation LED under motor
    bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=0.032, location=(mx, my, Z_BASE - 0.015))
    led = bpy.context.active_object
    led.name = f"NavLED_{tag}"
    led.data.materials.append(mat_led_front if is_front else mat_led_rear)
    led.parent = root

    # Independent propeller mesh whose origin is EXACTLY at the motor shaft (mx, my, Z_BASE + 0.125)
    prop_z = Z_BASE + 0.125
    bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=0.035, depth=0.03, location=(0, 0, 0))
    hub = bpy.context.active_object
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
    blade = bpy.context.active_object
    blade.scale = (0.76, 0.072, 0.012)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    # Join hub + blade into one mesh centered at local (0,0,0), then position at motor shaft
    bpy.ops.object.select_all(action="DESELECT")
    hub.select_set(True)
    blade.select_set(True)
    bpy.context.view_layer.objects.active = hub
    bpy.ops.object.join()
    prop = bpy.context.active_object
    prop.name = f"Prop_{tag}"
    prop.location = (mx, my, prop_z)
    prop.data.materials.append(mat_prop)
    prop.parent = root

out_path = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "public", "models", "uav-quadcopter.glb")
)
os.makedirs(os.path.dirname(out_path), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=out_path,
    export_format="GLB",
    export_apply=True,
    export_materials="EXPORT",
    export_yup=True,
)
print(f"Exported {out_path} ({os.path.getsize(out_path)} bytes)")
