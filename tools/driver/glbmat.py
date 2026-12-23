from prev import *
def drv_mat(alpha=False):
    m=bpy.data.materials.new('Driver'); m.use_nodes=True; t=m.node_tree; b=t.nodes['Principled BSDF']
    def im(f,cs):
        n=t.nodes.new('ShaderNodeTexImage'); n.image=bpy.data.images.load(f'/tmp/driver/work/{f}'); n.image.colorspace_settings.name=cs; return n
    c=im('driver_col.png','sRGB'); o=im('driver_orm.png','Non-Color'); n=im('driver_nor.png','Non-Color'); s=t.nodes.new('ShaderNodeSeparateColor'); t.links.new(o.outputs[0],s.inputs[0]); nm=t.nodes.new('ShaderNodeNormalMap'); t.links.new(n.outputs[0],nm.inputs['Color']); t.links.new(nm.outputs[0],b.inputs['Normal'])
    gt=bpy.data.node_groups.get('glTF Material Output') or bpy.data.node_groups.new('glTF Material Output','ShaderNodeTree')
    if not gt.interface.items_tree: gt.interface.new_socket('Occlusion',in_out='INPUT',socket_type='NodeSocketFloat')
    gn=t.nodes.new('ShaderNodeGroup'); gn.node_tree=gt; t.links.new(s.outputs[0],gn.inputs[0])
    t.links.new(c.outputs[0],b.inputs['Base Color']); t.links.new(s.outputs[1],b.inputs['Roughness']); t.links.new(s.outputs[2],b.inputs['Metallic']); return m
def part(n,v,f,u,mat):
    me=bpy.data.meshes.new(n); me.from_pydata([tuple(map(float,x)) for x in v],[],[list(map(int,x)) for x in f]); me.update(); o=bpy.data.objects.new(n,me); bpy.context.scene.collection.objects.link(o); l=me.uv_layers.new(name='UV'); l.data.foreach_set('uv',np.concatenate(u).ravel()); me.shade_smooth(); me.materials.append(mat); return o
def auto_smooth(o,ang=40):
    o.data.set_sharp_from_angle(angle=math.radians(ang))
