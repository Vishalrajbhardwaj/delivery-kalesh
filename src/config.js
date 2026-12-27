export const ROADS = [-81, -27, 27, 81];
export const BLOCKS = [-54, 0, 54];
export const ROAD_HALF = 7;
export const BOUND = 88;
export const RACE_LIMIT = 180;
export const DM_TIME = 120;
export const GHOST_TIME = 6;
export const GHOST_COOLDOWN = 18;

export const BRANDS = [
  { name: 'Kalesh Express', color: 0xff5a1f },
  { name: 'Jugaad Logistics', color: 0x1fb6ff },
  { name: 'Jaldi Baazi', color: 0xffd21f },
  { name: 'Chai-Speed Couriers', color: 0x8e5a2b },
  { name: 'Bhaiya Side Do', color: 0xb44bff },
  { name: 'Sharma Ji Parcel', color: 0x2ecc71 },
];

export const BOTS = [
  { name: 'Guddu', speed: 26.3, aggr: 0.95, color: 0xe63946 },
  { name: 'Pinky', speed: 27.0, aggr: 0.45, color: 0xff70a6 },
  { name: 'Chotu', speed: 25.4, aggr: 0.7, color: 0x3a86ff },
  { name: 'Bablu', speed: 24.6, aggr: 0.85, color: 0x8338ec },
  { name: 'Sweety', speed: 26.0, aggr: 0.3, color: 0x06d6a0 },
];

// Block order: row by row, north (-z) to south (+z), west to east.
// shops | market | flower | tech | museum | lake | park | orchard
// traffic: loops as [xLineA, xLineB, zLineA, zLineB, direction, vehicleCount]
export const ROUTES = [
  { id: 'market', name: 'Market Road', blurb: 'Bheed, thela aur bargaining. Horn bajao!',
    sky: 0xffd9a0, ground: 0xb9a48a,
    blocks: ['shops','market','shops','market','park','market','shops','market','shops'],
    pickups: [[-54,-81],[-81,-54],[-27,-54]], drop: [54,81],
    traffic: [[0,3,0,3,1,6],[1,2,1,2,-1,4],[0,2,1,3,1,3]] },
  { id: 'museum', name: 'Museum Mile', blurb: 'Itihaas dekho, lekin rukna mat.',
    sky: 0xbfe3ff, ground: 0xa9b08f,
    blocks: ['park','shops','museum','shops','museum','shops','museum','park','shops'],
    pickups: [[-81,54],[-54,81],[-27,54]], drop: [54,-81],
    traffic: [[0,3,0,3,-1,4],[1,2,0,3,1,3],[0,3,1,2,-1,3]] },
  { id: 'lake', name: 'Lake Circuit', blurb: 'Jheel ke chakkar. Girna mana hai.',
    sky: 0xa8e6ff, ground: 0x93b77a,
    blocks: ['park','shops','park','shops','lake','shops','park','shops','park'],
    pickups: [[-27,0],[-54,27],[-54,-27]], drop: [81,54],
    traffic: [[1,2,1,2,1,5],[0,3,0,3,1,4]] },
  { id: 'silicon', name: 'Silicon Loop', blurb: 'Traffic itna ki standup call scooter pe.',
    sky: 0xd5d8ff, ground: 0x9aa0a8,
    blocks: ['tech','tech','shops','tech','park','tech','shops','tech','tech'],
    pickups: [[54,81],[81,54],[27,54]], drop: [-54,-81],
    traffic: [[0,3,0,3,1,7],[0,3,0,3,-1,5],[1,2,1,2,1,4],[0,1,0,3,-1,3]] },
  { id: 'flower', name: 'Flower Bazaar', blurb: 'Genda phool aur gajab ka rush.',
    sky: 0xffc8dd, ground: 0xc2a58f,
    blocks: ['flower','shops','flower','market','flower','market','flower','shops','flower'],
    pickups: [[54,-81],[81,-54],[27,-54]], drop: [-81,54],
    traffic: [[0,3,0,3,-1,5],[0,2,0,2,1,4],[1,3,1,3,-1,3]] },
  { id: 'garden', name: 'Garden Road', blurb: 'Hariyali hi hariyali. Shortcut park se.',
    sky: 0xc9f2c7, ground: 0x8fb573,
    blocks: ['park','park','shops','park','lake','park','shops','park','park'],
    pickups: [[-81,-54],[-54,-81]], drop: [54,27],
    traffic: [[0,3,0,3,1,4],[1,2,1,2,-1,3]] },
  { id: 'orchard', name: 'Orchard Run', blurb: 'Aam ke ped, khaas delivery.',
    sky: 0xffe9a8, ground: 0xb5a46b,
    blocks: ['orchard','shops','orchard','orchard','market','orchard','orchard','shops','orchard'],
    pickups: [[81,-54],[54,-81]], drop: [-54,81],
    traffic: [[0,3,0,3,1,5],[0,3,1,2,1,3]] },
  { id: 'ring', name: 'Outer Ring', blurb: 'Lamba raasta, full speed.',
    sky: 0xffb6a0, ground: 0xa39a90,
    blocks: ['shops','tech','park','museum','lake','tech','orchard','market','shops'],
    pickups: [[-81,-81],[-81,-54],[-54,-81]], drop: [81,81],
    traffic: [[0,3,0,3,1,8],[0,3,0,3,-1,6]] },
];
