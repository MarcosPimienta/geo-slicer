// Offline fixture builder. All coordinates are local metres, Z up.
import { writeFileSync } from 'node:fs'
import { Cartesian3, Matrix4, Transforms } from 'cesium'

// A fixed seed gives every run the same buildings and measurements.
let seed = 42
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
const positions = [], colors = [], ids = [], indices = []
const properties = { name: ['Site'], height: [0], use: ['Ground'] }
let id = 0

// Split a face into two triangles and tag each vertex with its feature ID.
function quad(corners, rgb, shade = 1) {
  const i = ids.length
  indices.push(i,i+1,i+2,i,i+2,i+3)
  for (const [x,y,z] of corners) {
    positions.push(x,z,-y) // glTF is Y up
    colors.push(...rgb.map(v => (v * shade / 255) ** 2.2))
    ids.push(id)
  }
}

// Build a roof and four shaded walls in local metres.
function box(x,y,z,w,d,h,c) {
  const base = [[x,y,z],[x+w,y,z],[x+w,y+d,z],[x,y+d,z]]
  const top = base.map(([a,b]) => [a,b,z+h])
  quad(top,c)
  for (let i=0;i<4;i++) {
    const j = (i+1)%4
    quad([base[i],base[j],top[j],top[i]],c,[.81,.58,.67,.91][i])
  }
}

box(-320,-320,-12,640,640,12,[65,82,99])
for (let a=-3;a<=3;a++) for(let b=-3;b<=3;b++) {
  box(a*90-37,b*90-37,0,74,74,1,[120,139,151])
}
for (let a=-3;a<=3;a++) for(let b=-3;b<=3;b++) {
  for(const dx of [-34,3]) for(const dy of [-34,3]) {
    const x=a*90+dx, y=b*90+dy
    const w=21+random()*10, d=21+random()*10
    const floors = 2+Math.floor(random()**2 * 44 / (1+(a*a+b*b)*.32))
    const h=floors*4
    id++
    // Use one metadata row per building, shared by its walls, roof and details.
    properties.name.push('Building '+String(id).padStart(3,'0'))
    properties.height.push(h)
    properties.use.push(floors>10?'Office':'Residential')
    const wall = random()<.3 ? [138,185,201] : [216,228,232]
    box(x,y,1,w,d,h,wall)
    for(let f=1;f<floors;f++) {
      box(x-.15,y-.15,4*f,w+.3,d+.3,2.25,[93,128,149])
    }
    box(x+1,y+1,h+1,w-2,d-2,.2,[171,191,201])
    box(x+3,y+4,h+1,8,10,3,wall)
    box(x+13,y+5,h+1,5,5,2,wall)
  }
}

// Pack one batched 3D Tiles 1.0 model with a per-vertex feature ID.
const chunks=[], bufferViews=[], accessors=[]
let offset=0
// Record where an array lives in the binary buffer and how glTF should read it.
function attribute(array, type, componentType, bounds={}) {
  chunks.push(Buffer.from(array.buffer))
  bufferViews.push({buffer:0,byteOffset:offset,byteLength:array.byteLength})
  offset+=array.byteLength
  accessors.push({bufferView:bufferViews.length-1,type,componentType,
    count:array.length/(type==='VEC3'?3:1),...bounds})
}
attribute(new Float32Array(positions),'VEC3',5126,{min:[-320,-12,-320],max:[320,200,320]})
attribute(new Float32Array(colors),'VEC3',5126)
attribute(new Float32Array(ids),'SCALAR',5126)
attribute(new Uint32Array(indices),'SCALAR',5125)
// Pad each JSON section so the next block starts on an eight-byte boundary.
const json=(data,start=0)=>{
  const s=JSON.stringify(data)
  return Buffer.from(s+' '.repeat((8-(s.length+start)%8)%8))
}
// Pack header fields into unsigned 32-bit integers.
const u32=(...values)=>Buffer.from(new Uint32Array(values).buffer)
const model=json({
  asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],
  meshes:[{primitives:[{attributes:{POSITION:0,COLOR_0:1,_BATCHID:2},indices:3,material:0}]}],
  extensionsUsed:['KHR_materials_unlit'],
  materials:[{extensions:{KHR_materials_unlit:{}},doubleSided:true}],
  buffers:[{byteLength:offset}],bufferViews,accessors
})
const glb=Buffer.concat([Buffer.from('glTF'),u32(2,28+model.length+offset,model.length),
  Buffer.from('JSON'),model,u32(offset,0x004e4942),...chunks])
const features=json({BATCH_LENGTH:id+1},28), batch=json(properties)
const size=28+features.length+batch.length+glb.length
writeFileSync('public/district/site.b3dm',Buffer.concat([Buffer.from('b3dm'),
  u32(1,size,features.length,0,batch.length,0),features,batch,glb]))
// Anchor the local district axes to a geographic point on Earth.
const frame=Transforms.eastNorthUpToFixedFrame(Cartesian3.fromDegrees(-122.4,37.79))
writeFileSync('public/district/tileset.json',JSON.stringify({
  asset:{version:'1.0'},geometricError:650,
  root:{transform:Matrix4.toArray(frame),boundingVolume:{box:[0,0,94,320,0,0,0,320,0,0,0,106]},
    geometricError:0,refine:'ADD',content:{uri:'site.b3dm'}}
},null,2))
