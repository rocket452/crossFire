import argparse
import sys
import tempfile
from pathlib import Path

import bpy


def parse_arguments():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Bake the supplied procedural magma material into a private GLB.")
    parser.add_argument("--blend", type=Path, required=True, help="Source Magma Material.blend file")
    parser.add_argument("--out", type=Path, required=True, help="Output GLB path")
    parser.add_argument("--material", default="Material.001", help="Material datablock to bake")
    parser.add_argument("--resolution", type=int, default=1024, help="Square baked texture resolution")
    return parser.parse_args(args)


def bake_texture(material, image, bake_type, temporary_directory):
    nodes = material.node_tree.nodes
    image_node = nodes.new("ShaderNodeTexImage")
    image_node.image = image
    for node in nodes:
        node.select = node == image_node
    nodes.active = image_node

    bake_options = {
        "type": bake_type,
        "margin": 16,
        "use_clear": True,
        "target": "IMAGE_TEXTURES",
    }
    if bake_type == "NORMAL":
        bake_options["normal_space"] = "TANGENT"
    bpy.ops.object.bake(**bake_options)

    image.filepath_raw = str(Path(temporary_directory) / f"{image.name}.png")
    image.file_format = "PNG"
    image.save()
    image.pack()
    nodes.remove(image_node)


def main():
    args = parse_arguments()
    if args.resolution < 256 or args.resolution > 4096:
        raise ValueError("--resolution must be between 256 and 4096")
    if not args.blend.is_file():
        raise FileNotFoundError(f"Source blend file does not exist: {args.blend}")

    bpy.ops.wm.open_mainfile(filepath=str(args.blend))
    source_material = bpy.data.materials.get(args.material)
    if source_material is None or not source_material.use_nodes:
        raise ValueError(f"Node material not found: {args.material}")

    emission = next((node for node in source_material.node_tree.nodes if node.bl_idname == "ShaderNodeEmission"), None)
    principled = next((node for node in source_material.node_tree.nodes if node.bl_idname == "ShaderNodeBsdfPrincipled"), None)
    if emission is None or principled is None:
        raise ValueError("The source material must contain Emission and Principled BSDF nodes")
    base_color = tuple(principled.inputs["Base Color"].default_value)
    roughness = principled.inputs["Roughness"].default_value

    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=48, radius=1, location=(0, 0, 0))
    sphere = bpy.context.object
    sphere.name = "MagmaBall"
    sphere.data.name = "MagmaBallGeometry"
    for polygon in sphere.data.polygons:
        polygon.use_smooth = True
    sphere.data.materials.clear()
    sphere.data.materials.append(source_material)

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 8
    for obj in bpy.context.selected_objects:
        obj.select_set(False)
    sphere.select_set(True)
    bpy.context.view_layer.objects.active = sphere

    emissive_image = bpy.data.images.new("MagmaEmissive", width=args.resolution, height=args.resolution, alpha=False)
    normal_image = bpy.data.images.new("MagmaNormal", width=args.resolution, height=args.resolution, alpha=False)
    normal_image.colorspace_settings.name = "Non-Color"

    with tempfile.TemporaryDirectory(prefix="magma-material-") as temporary_directory:
        emission_strength = emission.inputs["Strength"].default_value
        try:
            emission.inputs["Strength"].default_value = 1
            bake_texture(source_material, emissive_image, "EMIT", temporary_directory)
        finally:
            emission.inputs["Strength"].default_value = emission_strength
        bake_texture(source_material, normal_image, "NORMAL", temporary_directory)

    baked_material = bpy.data.materials.new("MagmaBallBaked")
    baked_material.use_nodes = True
    baked_material.diffuse_color = base_color
    nodes = baked_material.node_tree.nodes
    nodes.clear()
    output = nodes.new("ShaderNodeOutputMaterial")
    output.location = (500, 0)
    shader = nodes.new("ShaderNodeBsdfPrincipled")
    shader.location = (200, 0)
    shader.inputs["Base Color"].default_value = base_color
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Emission Color"].default_value = (1, 1, 1, 1)
    shader.inputs["Emission Strength"].default_value = emission_strength

    emissive_node = nodes.new("ShaderNodeTexImage")
    emissive_node.image = emissive_image
    emissive_node.location = (-400, 180)
    normal_node = nodes.new("ShaderNodeTexImage")
    normal_node.image = normal_image
    normal_node.location = (-600, -180)
    normal_map = nodes.new("ShaderNodeNormalMap")
    normal_map.location = (-100, -180)
    baked_material.node_tree.links.new(emissive_node.outputs["Color"], shader.inputs["Emission Color"])
    baked_material.node_tree.links.new(normal_node.outputs["Color"], normal_map.inputs["Color"])
    baked_material.node_tree.links.new(normal_map.outputs["Normal"], shader.inputs["Normal"])
    baked_material.node_tree.links.new(shader.outputs["BSDF"], output.inputs["Surface"])
    sphere.data.materials.clear()
    sphere.data.materials.append(baked_material)

    args.out.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(args.out),
        export_format="GLB",
        use_selection=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
    )
    print(f"Exported baked magma material to {args.out}")


if __name__ == "__main__":
    main()
