import * as T from 'three'
import {Actor,type People} from './actors'
import type {Outfit} from './figure'

// The people who belong to each location. They carry no bounty. On Recruit they
// all wear an orange helmet. At other levels only a scan tells them apart.
type Wear=Partial<Outfit>
type Local=[title:string,wear:Outfit]
const pale=0xe0ac8c,fair=0xcf9673,olive=0xb8805c,tan=0xa06a4a,brown=0x7d4f38,deep=0x57352a
const black=0x14100e,dark=0x2b1d14,chestnut=0x4e2f1c,sand=0x9a7442,grey=0x8b8782,white=0xc9c5bd,ginger=0x7d3a18
const him=(title:string,skin:number,hair:number,wear:Wear):Local=>[title,{top:0x555555,trim:0x333333,trousers:0x2e3543,shoe:0x2f251d,hair,skin,
  cloth:2,front:0,hat:'none',hatColor:0,look:[1,.3,0],helmet:true,prop:'none',...wear}]
const her=(title:string,skin:number,hair:number,wear:Wear):Local=>him(title,skin,hair,{build:'woman',style:'long',look:[.75,.95,0],...wear})
const vis={top:0xd9591a,trim:0xd8dccb,cloth:5,front:2,collar:0xc64f16} as const,lime={top:0xb9c41e,trim:0xd8dccb,cloth:5,front:2,collar:0xa5af1a} as const
const suit=(color:number,tie=0x7a1f2b)=>({top:color,trim:tie,shirt:true,trousers:color,collar:color,cloth:3,front:3,shoe:0x15110e}) as const

const residents:Local[][]=[[
  // The Harbor
  him('Docker',tan,black,{...vis,trousers:0x35415c,hat:'beanie',hatColor:0x26303a,look:[1,.3,.8]}),
  her('Port inspector',fair,chestnut,{top:0x27405f,trim:0x16263a,trousers:0x23262d,cloth:4,front:2,collar:0x27405f,style:'pony',prop:'phone'}),
  him('Fisherman',fair,grey,{top:0xc79a1c,trim:0x7d6010,trousers:0x3c4433,cloth:4,front:2,hood:true,hat:'beanie',hatColor:0x23405a,look:[1,.3,1],build:'stout',prop:'cigarette'}),
  him('Deckhand',brown,black,{top:0x1d2940,trousers:0x2c3a5b,curl:.006,sleeve:.8,prop:'cup'}),
  her('Welder',olive,black,{top:0x40566b,trim:0x2b3b4b,trousers:0x40566b,cloth:0,front:2,collar:0x40566b,style:'bun',glove:0x8b6a3d}),
  him('Ship’s officer',pale,sand,{...suit(0x1b2438),hat:'cap',hatColor:0xe4e2da,look:[1,.3,.5],prop:'case'}),
  him('Crane driver',deep,black,{...lime,trousers:0x2c2f35,buzz:true,prop:'phone'}),
  her('Clerk',brown,black,{top:0xa8492f,trim:0x5d2517,trousers:0x2b2f3a,style:'bun',prop:'cup'}),
  him('Old sailor',pale,white,{top:0x28354a,trim:0xd8d4c8,print:1,trousers:0x4b4a44,build:'slim',hat:'beret',hatColor:0x1a2333,look:[1,.3,.9]}),
  him('Mechanic',olive,dark,{top:0x3d4a57,trim:0x232b33,trousers:0x3d4a57,cloth:0,front:1,collar:0x3d4a57,build:'stout',hat:'cap',hatColor:0x9b2f22}),
  her('Customs officer',tan,black,{top:0xc8ccd2,trim:0x8d939b,trousers:0x1c2434,cloth:3,front:1,collar:0xc8ccd2,style:'pony',sleeve:.75,prop:'phone'}),
  him('Docker',fair,ginger,{...vis,trousers:0x54503f,look:[1,.3,1],prop:'cigarette'})
],[
  // Downtown
  her('Lawyer',fair,dark,{...suit(0x2a2d36),style:'bob',skirt:{color:0x2a2d36,hem:.5},prop:'phone'}),
  him('Banker',pale,grey,{...suit(0x343943,0x27497a),prop:'case'}),
  him('Student',olive,black,{top:0x6b7f63,trim:0x3f4d3a,trousers:0x33415c,hood:true,shoe:0xd9d6cf,curl:.005,prop:'phone'}),
  her('Designer',deep,black,{top:0xc9a227,trim:0x7a6014,trousers:0x22252b,style:'bun',wrap:0x8d2f3f,prop:'cup'}),
  him('Tourist',pale,sand,{top:0x5a86a8,trim:0xe6e1d2,trousers:0x8a7c61,shoe:0xd9d6cf,print:3,cloth:0,front:1,collar:0x5a86a8,sleeve:.8,knee:.52,build:'stout',hat:'cap',hatColor:0xc9bfa6,prop:'camera'}),
  her('Shopper',tan,chestnut,{top:0x8c3350,trim:0x4e1a2b,trousers:0x2b2f38,cloth:4,front:2,collar:0x8c3350,prop:'bag'}),
  him('Office worker',brown,black,{top:0xb9c6d6,trim:0x7d8a9a,trousers:0x2a2e39,cloth:3,front:1,collar:0xb9c6d6,look:[1,.3,.8],prop:'cup'}),
  her('Pensioner',pale,white,{top:0x6f7f93,trim:0x43505f,trousers:0x4a4653,style:'bob',skirt:{color:0x4c4a5c,hem:.36},wrap:0xb7a7c4,prop:'bag'}),
  him('Street vendor',olive,black,{top:0xa84b2b,trim:0x5c2614,trousers:0x3b3d42,print:3,cloth:0,front:1,collar:0xa84b2b,build:'stout',look:[1,.3,1]}),
  her('Nurse',olive,black,{top:0x4c9a97,trim:0x2f6361,trousers:0x4c9a97,shoe:0xe6e4dd,cloth:0,sleeve:.7,style:'pony',prop:'phone'}),
  him('Pensioner',fair,white,{top:0x7a6a4f,trim:0x4b402e,trousers:0x4b4d50,cloth:0,front:1,collar:0x7a6a4f,build:'slim',hat:'beret',hatColor:0x4f4638,look:[1,.3,.4]}),
  him('Bike courier',tan,dark,{top:0x1f8a70,trim:0x0f4a3c,trousers:0x1d2025,cloth:4,front:2,shades:true,look:[1,.3,.6],prop:'cigarette'})
],[
  // Desert Outpost
  him('Trader',tan,black,{top:0xd8cbb0,trim:0xa89a7d,trousers:0xc9bb9c,cloth:0,front:1,collar:0xd8cbb0,hat:'turban',hatColor:0xe8e2d3,look:[1,.3,1]}),
  her('Teacher',olive,black,{top:0x3f6673,trim:0x24414b,trousers:0x2b2f38,cloth:0,style:'scarf',hatColor:0xc9a36a,skirt:{color:0x3f6673,hem:.13}}),
  him('Camel guide',brown,black,{top:0x8a5a34,trim:0x553419,trousers:0xb9a27a,cloth:0,hat:'turban',hatColor:0x3b5f8c,look:[1,.3,.8],build:'slim',prop:'cigarette'}),
  her('Doctor',tan,black,{top:0xe2ded2,trim:0xaaa695,trousers:0x4b4f55,cloth:0,front:1,collar:0xe2ded2,style:'scarf',hatColor:0x3d7a78,prop:'case'}),
  him('Driver',olive,black,{top:0x7f8a5c,trim:0x4d5536,trousers:0x4a443b,cloth:0,front:1,collar:0x7f8a5c,sleeve:.8,build:'stout',look:[1,.3,.7],prop:'phone'}),
  her('Weaver',brown,black,{top:0x9b2f3a,trim:0xd8a24a,trousers:0x2b2f38,cloth:0,print:1,style:'scarf',hatColor:0x7a2130,skirt:{color:0x7d2431,hem:.12},prop:'bag'}),
  him('Elder',tan,white,{top:0xcfc6b2,trim:0x9d947d,trousers:0xcfc6b2,cloth:0,build:'slim',hat:'turban',hatColor:0xf0ece2,look:[1,.3,1]}),
  him('Photographer',pale,ginger,{top:0xa59a78,trim:0x6e6549,trousers:0x6b6146,cloth:0,front:1,collar:0xa59a78,sleeve:.85,hat:'sunhat',hatColor:0xc9b58a,look:[1,.3,.6],prop:'camera'}),
  her('Student',olive,black,{top:0xb8856a,trim:0x7b523d,trousers:0x35506b,style:'scarf',hatColor:0xe5d6c3,prop:'phone'}),
  him('Mechanic',brown,black,{top:0x4b5a66,trim:0x2c363e,trousers:0x4b5a66,cloth:0,front:2,curl:.006}),
  him('Tea seller',tan,black,{top:0xe0d6bf,trim:0x7a2f26,trousers:0x5b5344,cloth:0,print:1,build:'stout',look:[1,.3,1],prop:'cup'}),
  her('Engineer',fair,sand,{top:0xc7b994,trim:0x8c8061,trousers:0x7b6f52,cloth:0,front:1,collar:0xc7b994,hat:'sunhat',hatColor:0xe2d5b4,style:'pony',shades:true,sleeve:.85})
],[
  // Alpine Base
  him('Ski guide',fair,sand,{top:0xc0392b,trim:0x6e1d15,trousers:0x22262e,cloth:4,front:2,hood:true,glove:0x1b1c1f,hat:'beanie',hatColor:0xf0ead8,shades:true,look:[1,.3,.7]}),
  her('Skier',pale,sand,{top:0x2fa4b8,trim:0x176370,trousers:0xe6e8ec,cloth:4,front:2,hood:true,glove:0x2a2c33,hat:'beanie',hatColor:0xe25d7a,shades:true}),
  him('Lift engineer',olive,black,{...lime,trousers:0x2d3440,glove:0x3a342a,hat:'beanie',hatColor:0x222831,prop:'cigarette',look:[1,.3,.9]}),
  her('Climber',tan,black,{top:0x6b3fa0,trim:0x3c2160,trousers:0x2e3238,cloth:4,front:2,glove:0x1f2024,style:'pony',wrap:0xd8a24a,prop:'cup'}),
  him('Radio operator',pale,ginger,{top:0x3f5a49,trim:0x263a2e,trousers:0x3b3f46,wrap:0x7d2f2a,look:[1,.3,1],prop:'phone'}),
  her('Geologist',brown,black,{top:0xc56a1d,trim:0x723a0c,trousers:0x3a3f49,cloth:4,front:2,hood:true,glove:0x2a2623,hat:'beanie',hatColor:0x3b4a66,style:'pony'}),
  him('Innkeeper',fair,grey,{top:0x7c2a2a,trim:0x2a1414,trousers:0x43392f,cloth:0,print:3,front:1,collar:0x7c2a2a,build:'stout',wrap:0x47553d,look:[1,.3,1],prop:'cup'}),
  her('Hiker',fair,chestnut,{top:0x35679a,trim:0x1c3a5a,trousers:0x4b4f43,cloth:4,front:2,glove:0x24262b,hat:'beanie',hatColor:0xd8c9a2,style:'long',prop:'camera'}),
  him('Snowplough driver',brown,black,{...vis,trousers:0x2c2f35,glove:0x4a4d52,hat:'beanie',hatColor:0x5c1f1f,build:'stout'}),
  her('Doctor',olive,grey,{top:0xdedfe2,trim:0x9aa0a8,trousers:0x39404d,cloth:4,front:2,glove:0x4d3f34,style:'bob',wrap:0xb03a3a,prop:'case'}),
  him('Student',olive,dark,{top:0xd6b23a,trim:0x826a18,trousers:0x2b2f38,cloth:4,front:2,hood:true,glove:0x1f2024,build:'slim',prop:'phone'}),
  him('Shepherd',pale,white,{top:0x6b5a43,trim:0x40352a,trousers:0x4a463d,cloth:2,hat:'cap',hatColor:0x4d463a,wrap:0x9b8b6b,look:[1,.3,1]})
],[
  // Neon District
  her('Singer',fair,0x8d1f5c,{top:0x1b1b20,trim:0x0c0c0f,trousers:0x17181c,cloth:4,front:2,collar:0x1b1b20,style:'bob',skirt:{color:0x8a1f4d,hem:.52},look:[.8,1,0],prop:'phone'}),
  him('Clubber',olive,black,{top:0x2a6fd0,trim:0x143a70,trousers:0x17191e,cloth:4,front:2,hood:true,shoe:0xe6e4dd,prop:'cigarette'}),
  him('Cook',tan,black,{top:0xe6e4dc,trim:0xb0aea4,trousers:0x2b2d33,cloth:0,front:1,sleeve:.8,build:'stout',hat:'beanie',hatColor:0xe6e4dc,prop:'cigarette'}),
  her('Bartender',deep,black,{top:0x17181b,trim:0x0d0d0f,trousers:0x1b1d22,cloth:3,front:1,collar:0x17181b,style:'pony',sleeve:.8,prop:'phone'}),
  him('Salaryman',fair,black,{...suit(0x272b35),build:'slim',prop:'case'}),
  her('Student',fair,black,{top:0xd9d5cb,trim:0x1f2a44,trousers:0x22252b,print:1,style:'long',skirt:{color:0x1f2a44,hem:.46},prop:'bag'}),
  him('Doorman',brown,black,{...suit(0x141519,0x0b0b0d),buzz:true,build:'stout',shades:true}),
  her('Gamer',pale,0x2f6fa8,{top:0x7a3fb0,trim:0x43205f,trousers:0x202329,hood:true,style:'bob',shoe:0xe6e4dd,prop:'cup'}),
  him('Taxi driver',olive,grey,{top:0x7b6a4a,trim:0x4a3f2b,trousers:0x34373d,cloth:4,front:2,collar:0x7b6a4a,hat:'cap',hatColor:0xb58a1a,look:[1,.3,.8],prop:'cup'}),
  him('DJ',deep,black,{top:0xd2452c,trim:0x74210f,trousers:0x22252b,hood:true,curl:.008,hat:'cap',hatColor:0x15161a,prop:'phone'}),
  her('Tailor',tan,white,{top:0x4a3550,trim:0x2b1d2f,trousers:0x2b2a31,style:'bun',wrap:0xb7863a,prop:'bag'}),
  him('Busker',fair,ginger,{top:0x47603a,trim:0x141b10,trousers:0x35415c,cloth:0,print:3,front:1,collar:0x47603a,wrap:0x7d2430,look:[1,.3,1]})
],[
  // Private Island
  her('Guest',fair,sand,{top:0xf0ead8,trim:0xd2577a,trousers:0xe7dcc4,cloth:0,print:2,sleeve:.4,skirt:{color:0xf0ead8,hem:.32},hat:'sunhat',hatColor:0xe6d3a3,shades:true,shoe:0xb98d5e}),
  him('Guest',pale,grey,{top:0x2f8fa0,trim:0xf2b134,trousers:0xe3d9c2,cloth:0,print:2,front:1,collar:0x2f8fa0,sleeve:.75,knee:.55,build:'stout',shoe:0x9b7a52,prop:'cup'}),
  her('Waitress',brown,black,{top:0xf2f0ea,trim:0xbab7ad,trousers:0x1d1f24,cloth:3,front:1,collar:0xf2f0ea,sleeve:.7,style:'bun',skirt:{color:0x1d1f24,hem:.5}}),
  him('Boat captain',tan,white,{top:0xf4f3ee,trim:0xb7b5ab,trousers:0x22304c,cloth:3,front:1,collar:0xf4f3ee,sleeve:.8,hat:'cap',hatColor:0xf4f3ee,look:[1,.3,1],shades:true}),
  her('Guest',deep,black,{top:0xe07a2f,trim:0xf4d35e,trousers:0xe07a2f,cloth:0,print:2,sleeve:.35,style:'long',skirt:{color:0xc4531f,hem:.2},shades:true,shoe:0x8d6237,prop:'phone'}),
  him('Gardener',brown,black,{top:0x5b7a4a,trim:0x36492c,trousers:0x7a6c4e,cloth:0,sleeve:.8,knee:.5,hat:'sunhat',hatColor:0xc7b07a}),
  him('Guest',olive,dark,{top:0xe8e6df,trim:0xaeb0ad,trousers:0x35506b,cloth:0,sleeve:.7,knee:.56,shades:true,build:'slim',shoe:0xd9d6cf,prop:'camera'}),
  her('Yoga teacher',tan,chestnut,{top:0x4fa3a0,trim:0x2c6664,trousers:0x2b3a4a,cloth:2,sleeve:.3,style:'pony',shoe:0xd9d6cf}),
  him('Barman',olive,black,{top:0xc8553d,trim:0xf0d9b0,trousers:0x2a2d33,cloth:0,print:2,front:1,collar:0xc8553d,sleeve:.75,look:[1,.3,.7],prop:'cup'}),
  her('Guest',pale,white,{top:0x9fb8d8,trim:0xf4f1e6,trousers:0xf0ede3,cloth:0,print:1,sleeve:.8,style:'bob',hat:'sunhat',hatColor:0xf3ead2,prop:'bag'}),
  him('Guest',fair,sand,{top:0xf2c14e,trim:0xc4572b,trousers:0x4f6d7a,cloth:0,print:2,front:1,collar:0xf2c14e,sleeve:.75,knee:.55,shoe:0x9b7a52,look:[1,.3,.4],prop:'phone'}),
  her('Receptionist',olive,black,{top:0x24506b,trim:0x14303f,trousers:0xe9e4d6,cloth:3,front:1,collar:0x24506b,sleeve:.75,style:'pony',prop:'phone'})
],[
  // Copper Canyon
  him('Miner',tan,black,{...vis,trousers:0x4b4534,look:[1,.3,1],glove:0x8b6a3d}),
  her('Geologist',fair,sand,{top:0x8a6f47,trim:0x574428,trousers:0x5b5a4a,cloth:0,print:3,front:1,collar:0x8a6f47,style:'pony',hat:'sunhat',hatColor:0xb79a66,prop:'bag'}),
  him('Blaster',brown,black,{...lime,trousers:0x3b3d42,buzz:true,build:'stout',prop:'cigarette'}),
  him('Surveyor',pale,ginger,{top:0x6f8b9c,trim:0x425763,trousers:0x6b5c43,cloth:0,front:1,collar:0x6f8b9c,sleeve:.85,hat:'cap',hatColor:0x9b7a3d,look:[1,.3,.6],prop:'camera'}),
  her('Medic',olive,black,{top:0xa8332c,trim:0xe4e0d6,trousers:0x2c313b,cloth:5,front:2,style:'bun',prop:'case'}),
  him('Truck driver',fair,grey,{top:0x7d3f2c,trim:0x20130e,trousers:0x36435e,cloth:0,print:3,front:1,collar:0x7d3f2c,build:'stout',hat:'cap',hatColor:0x33373d,look:[1,.3,1],prop:'cup'}),
  him('Mechanic',olive,black,{top:0x38506b,trim:0x213040,trousers:0x38506b,cloth:0,front:2,curl:.005,glove:0x2b2c2f}),
  her('Shift manager',deep,black,{...vis,trousers:0x2b2f38,style:'pony',prop:'phone'}),
  him('Miner',brown,white,{top:0x9a8c6a,trim:0x665c43,trousers:0x4e4a3e,cloth:0,build:'slim',look:[1,.3,.9]}),
  him('Cook',tan,black,{top:0xdedacf,trim:0xa9a598,trousers:0x4a4d52,cloth:0,sleeve:.8,build:'stout',wrap:0xa83228,prop:'cigarette'}),
  her('Miner',olive,chestnut,{...lime,trousers:0x3a4a63,style:'bun',glove:0x6e7176}),
  him('Foreman',fair,dark,{top:0xb58a4a,trim:0x72552a,trousers:0x4b3f31,cloth:4,front:2,collar:0xb58a4a,hat:'cap',hatColor:0x2b2f33,look:[1,.3,.8],prop:'phone'})
]]

const canopies=[0x1b1d22,0x8c2f39,0x2f5d8a,0xd9b13b,0x3f6b4f]
// Rain brings out umbrellas, and nobody wears shorts in the snow.
function dress(wear:Outfit,i:number,climate:number):Outfit{
  if(climate===2&&i%2===0&&wear.cloth!==5)return {...wear,prop:'umbrella',shades:false,sleeve:undefined,trim:wear.print?wear.trim:canopies[i/2%5]}
  if(climate===4)return {...wear,sleeve:undefined,knee:undefined,wrap:wear.wrap??[0x7d2f2a,0x31465f,0xb7a07a][i%3],hat:wear.hat==='sunhat'?'beanie':wear.hat}
  return climate===5?{...wear,shades:false}:wear
}
// How many residents each quality level can afford.
export const crowds=[5,8,10,12]
export const firstLocal=12
export class Locals{
  people:Actor[]=[]
  private key=''
  constructor(private scene:T.Scene,private source:People){}
  // Keep the same residents for a rematch. Clear out the old ones otherwise.
  gather(map:number,climate:number,quality:number){
    const key=[map,climate===2||climate===4||climate===5?climate:0,quality].join()
    if(key===this.key)return this.people
    for(const a of this.people)a.dispose()
    this.key=key
    // Start somewhere else in the list each visit, so faces change between contracts.
    const list=residents[map],from=quality>2?0:Math.floor(Math.random()*list.length)
    return this.people=Array.from({length:crowds[quality]},(_,i)=>{
      const [title,wear]=list[(from+i)%list.length]
      return new Actor(6,this.scene,this.source,firstLocal+i,dress(wear,i,climate),title)
    })
  }
}
