const models={
 gt3:{redline:8550,top:302,mass:1280,power:385,force:6700,aero:1,drag:.628,note:'Balanced GT3 setup for long stints.'},
 vela:{redline:9400,top:334,mass:1250,power:510,force:7600,aero:1.17,drag:.65,note:'Lightweight • high downforce for fast corners.'},
 aero:{redline:6750,top:364,mass:1470,power:640,force:8600,aero:.94,drag:.51,note:'Longtail • low drag and strong straight-line speed.'}
};
function modelSuffix(){const id=$('modelChoice').value;return (city?'.harbour':'')+(id==='gt3'?'':'.'+id)}
function selectModel(){
 const choice=$('modelChoice'),id=choice.value,spec=models[id];
 if(!spec||activeBody===id)return;
 // The other cars come a moment after the menu has opened. Until then the one before stays.
 if(!carMeshes[id].length){withCar(id,()=>{if(choice.value===id)tune()});return}
 $('character').textContent=spec.note;
 $('specs').textContent='AWD   /   '+spec.power+' KW   /   '+spec.mass.toLocaleString('en-US')+' KG';
 $('modelTitle').textContent=choice.selectedOptions[0].textContent;
 for(const [key,meshes] of Object.entries(carMeshes))for(const part of meshes)part.visible=key===id;
 activeBody=id
}
