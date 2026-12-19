How car_v3.glb was made (Blender 5.3.1 as a Python module, `pip install bpy==5.3.1`):

    git clone -b claude/car-v3-detail https://github.com/paudelbaibhav/open-blend-eye
    python export_car.py open-blend-eye open-blend-eye/plans/car_v3.json car_v3.blend   # builds the detailed car, saves /home/user/car_v3.blend
    python export_car2.py /home/user/car_v3.blend car_v3.glb                            # plain materials, lighter mesh (~182k triangles), GLB

export_car2.py swaps the film's shader setups for plain colours (paint #0c2c66 with clear coat, glass, chrome...)
that the browser can draw, and thins the body mesh (Decimate) so the page stays light.
