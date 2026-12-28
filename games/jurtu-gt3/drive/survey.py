from pathlib import Path
s=Path('../Jurtu-GT3.html').read_text()
for label,i,alt,dist in [('valley',1140,35,70),('ridge',3000,110,210),('bend',4580,9,18)]:
 view=s.replace('cam.updateProjectionMatrix();renderer.render(scene,cam)',f'''let pos=track[{i}];cam.position.set(pos.x+{dist},pos.z+{alt},-pos.y+{dist}*.55);cam.lookAt(pos.x,pos.z,-pos.y);cam.fov=58;cam.updateProjectionMatrix();renderer.render(scene,cam)''').replace('let last=performance.now()',f'near={i};car=new Vehicle(track[near].x,track[near].y,track[near].h);let last=performance.now()')
 Path('/private/tmp/gtplants/'+label+'.html').write_text(view)
