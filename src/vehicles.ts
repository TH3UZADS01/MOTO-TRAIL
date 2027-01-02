export type VehicleId =
  | "saveiro"
  | "gsx750"
  | "twister"
  | "xt660r" | "tiger660" | "tiger800" | "africaTwin"
  | "r1200gs"
  | "pop"
  | "cub"
  | "urban"
  | "caloi"
  | "cg150"
  | "biz"
  | "r15"
  | "xj6"
  | "harley"
  | "ktm450" | "yz450f" | "crf450r"
  | "sahara";

export interface TorquePoint {
  rpm: number;
  torqueNm: number;
}

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  note: string;
  maxSpeed: number; // Nominal reference for tuning. Gearing sets the actual road speed at cutoff.
  aerodynamicDrag: number;
  tuckDragReduction?: number;
  power: number;
  engineBrake: { peakNm: number; exponent: number; response: number };
  wheelbase: number;
  eyeHeight: number;
  gears: number;
  gearRatios: number[];
  finalDrive: number;
  wheelRadius: number;
  idleRpm: number;
  stallRpm: number;
  clutchEngagementRpm: number;
  peakPowerRpm: number;
  redlineRpm: number;
  topGearLimitRpm?: number;
  // Frequência das interrupções do limitador (ciclos por segundo), independente do RPM máximo.
  cutFrequencyHz: number;
  accelerationScale?: number;
  accelerationProfile?: {
    low: number;
    high: number;
    transitionKmh: [number, number];
  };
  torqueCurve: TorquePoint[];
  gearMinSpeedKmh: number[];
  centerOfMassHeight: number;
  centerOfMassRearDistance: number;
  riderMass: number;
  audio:
    | "engine"
    | "moped"
    | "cg150"
    | "r15"
    | "xj6"
    | "harley"
    | "ktm450"
    | "sahara"
    | "gsx750"
    | "twister"
    | "r1200gs"
    | "xt660r" | "tiger660" | "tiger800" | "africaTwin" | "saveiro";
  pitch: number;
  filter: number;
  mass?: number;
  braking?: number;
  stability?: number;
  wheelieAssist?: number;
}

// All values are gameplay tuning, not manufacturer dyno specifications.
const saharaTwisterCutHz = 9;

export function isVehicleId(value:unknown):value is VehicleId {
  return vehicles.some(vehicle=>vehicle.id===value);
}

export const vehicles: VehicleSpec[] = [
  // XRE300 Sahara: Honda gasoline torque and power peaks; intermediate points and gearing are game estimates.
  // Mass includes fuel and fluids.
  {
    id: "sahara",
    engineBrake: { peakNm: 9, exponent: 1.15, response: 5 },
    name: "Honda Sahara 300 2026",
    note: "293,5 cc · trail moderna · 6 marchas",
    maxSpeed: 150 / 3.6,
    aerodynamicDrag: 0.0015,
    power: 2.2,
    wheelbase: 1.425,
    eyeHeight: 1.6,
    gears: 6,
    gearRatios: [3, 2.0, 1.52, 1.24, 1.05, 0.91],
    finalDrive: 7.4,
    wheelRadius: 0.325,
    idleRpm: 1300,
    stallRpm: 950,
    clutchEngagementRpm: 2000,
    peakPowerRpm: 7500,
    redlineRpm: 8500,
    cutFrequencyHz: saharaTwisterCutHz,
    torqueCurve: [
      { rpm: 1300, torqueNm: 12 },
      { rpm: 2500, torqueNm: 17 },
      { rpm: 4000, torqueNm: 23 },
      { rpm: 5750, torqueNm: 26.5 },
      { rpm: 6500, torqueNm: 25.7 },
      { rpm: 7500, torqueNm: (24.8 * 735.49875) / ((7500 * 2 * Math.PI) / 60) },
      { rpm: 8000, torqueNm: 21.6 },
      { rpm: 8500, torqueNm: 20 },
    ],
    gearMinSpeedKmh: [0, 18, 30, 43, 55, 65],
    centerOfMassHeight: 0.73,
    centerOfMassRearDistance: 0.71,
    riderMass: 75,
    audio: "sahara",
    pitch: 1,
    filter: 6500,
    mass: 159,
    braking: 1.08,
    stability: 1.16,
    wheelieAssist: 0.65,
  },
  // CG 150 Titan KS: Honda's torque and power peaks, five gear ratios and rear tire size.
  // Intermediate torque points, drag and acceleration are calibrated for the game.
  {
    id: "cg150",
    engineBrake: { peakNm: 6, exponent: 1.1, response: 7 },
    name: "Honda CG Titan 150 2008",
    note: "149,2 cc · 14,2 cv · 5 marchas",
    maxSpeed: 125 / 3.6,
    aerodynamicDrag: 0.00173,
    accelerationScale: .96,
    power: 1.30,
    wheelbase: 1.323,
    eyeHeight: 1.6,
    gears: 5,
    gearRatios: [2.785, 1.789, 1.350, 1.090, 0.937],
    finalDrive: 3.350 * 2.687,
    wheelRadius: 0.3096,
    idleRpm: 1400,
    stallRpm: 1100,
    clutchEngagementRpm: 1800,
    peakPowerRpm: 8000,
    redlineRpm: 9500,
    cutFrequencyHz: 16,
    torqueCurve: [
      { rpm: 1400, torqueNm: 6.5 },
      { rpm: 3000, torqueNm: 10 },
      { rpm: 5000, torqueNm: 12.4 },
      { rpm: 6500, torqueNm: 1.35 * 9.80665 },
      { rpm: 8000, torqueNm: (14.2 * 735.49875 * 60) / (2 * Math.PI * 8000) },
      { rpm: 8750, torqueNm: 11.29 },
      { rpm: 9500, torqueNm: 10.1 },
    ],
    gearMinSpeedKmh: [0, 18, 35, 50, 70],
    centerOfMassHeight: 0.66,
    centerOfMassRearDistance: 0.68,
    riderMass: 75,
    audio: "cg150",
    pitch: 1,
    filter: 7000,
    mass: 118,
    braking: 0.98,
    stability: 1.12,
  },
  {
    id: "pop",
    engineBrake: { peakNm: 3.8, exponent: 1.1, response: 6 },
    name: "Honda Pop 110i 2024",
    note: "Leve e ágil · 7,9 cv · 4 marchas",
    maxSpeed: 96 / 3.6,
    aerodynamicDrag: 0.00204,
    power: 0.75,
    accelerationScale: 0.8,
    wheelbase: 1.238,
    eyeHeight: 1.48,
    gears: 4,
    gearRatios: [2.615, 1.555, 1.136, 0.875],
    finalDrive: 4.058 * 2.428,
    wheelRadius: 0.2578,
    idleRpm: 1400,
    stallRpm: 1050,
    clutchEngagementRpm: 1800,
    peakPowerRpm: 7250,
    redlineRpm: 8500,
    cutFrequencyHz: 5,
    torqueCurve: [
      { rpm: 1400, torqueNm: 4.5 },
      { rpm: 3000, torqueNm: 7.5 },
      { rpm: 5000, torqueNm: 0.9 * 9.80665 },
      { rpm: 6000, torqueNm: 8.3 },
      { rpm: 7250, torqueNm: (7.9 * 735.49875 * 60) / (2 * Math.PI * 7250) },
      { rpm: 8000, torqueNm: 6.85 },
      { rpm: 8500, torqueNm: 6.3 },
    ],
    gearMinSpeedKmh: [0, 18, 32, 50],
    centerOfMassHeight: 0.62,
    centerOfMassRearDistance: 0.64,
    riderMass: 75,
    audio: "engine",
    pitch: 1,
    filter: 3000,
    mass: 91,
    braking: 0.9,
  },
  {
    id: "cub",
    engineBrake: { peakNm: 3.5, exponent: 1.2, response: 5 },
    name: "Honda Super Cub C125",
    tuckDragReduction: 0.384,
    note: "Clássica de escudo creme · 9,8 cv · 4 marchas",
    maxSpeed: 105 / 3.6,
    aerodynamicDrag: 0.00208,
    power: 0.9,
    wheelbase: 1.22,
    eyeHeight: 1.46,
    gears: 4,
    // Internal ratios from the C125 spec. Final drive includes primary reduction.
    gearRatios: [2.500, 1.550, 1.150, 0.923],
    finalDrive: 8.70,
    wheelRadius: 0.295,
    idleRpm: 1350,
    stallRpm: 980,
    clutchEngagementRpm: 1700,
    peakPowerRpm: 7500,
    redlineRpm: 9200,
    cutFrequencyHz: 5,
    torqueCurve: [
      { rpm: 1350, torqueNm: 5 },
      { rpm: 3000, torqueNm: 8 },
      { rpm: 5000, torqueNm: 10.4 },
      { rpm: 6250, torqueNm: 10.15 },
      { rpm: 7500, torqueNm: (7200 * 60) / (2 * Math.PI * 7500) },
      { rpm: 8000, torqueNm: 8.55 },
      { rpm: 8500, torqueNm: 7.85 },
      { rpm: 9000, torqueNm: 7.0 },
      { rpm: 9200, torqueNm: 6.66 },
    ],
    gearMinSpeedKmh: [0, 15, 25, 38],
    centerOfMassHeight: 0.59,
    centerOfMassRearDistance: 0.63,
    riderMass: 75,
    audio: "engine",
    pitch: 0.88,
    filter: 1300,
    mass: 111,
    braking: 0.86,
  },
  {
    id: "urban",
    engineBrake: { peakNm: 2.5, exponent: 1.2, response: 6 },
    name: "Honda ML 125 1987",
    note: "124 cm³ · OHV 4T · 11 cv · 5 marchas · 99,4 kg a seco",
    maxSpeed: 115 / 3.6,
    aerodynamicDrag: 0.00225,
    power: 1.32,
    wheelbase: 1.304,
    eyeHeight: 1.5,
    gears: 5,
    gearRatios: [2.769, 1.882, 1.400, 1.130, 0.960],
    finalDrive: 3.333 * 3.071,
    wheelRadius: 0.30,
    idleRpm: 1500,
    stallRpm: 1010,
    clutchEngagementRpm: 1750,
    peakPowerRpm: 9000,
    redlineRpm: 10000,
    cutFrequencyHz: 12,
    torqueCurve: [
      { rpm: 1500, torqueNm: 3.8 },
      { rpm: 3200, torqueNm: 6.1 },
      { rpm: 5000, torqueNm: 7.9 },
      { rpm: 6500, torqueNm: 8.9 },
      { rpm: 7500, torqueNm: 0.94 * 9.80665 },
      { rpm: 9000, torqueNm: 8.584 },
      { rpm: 9500, torqueNm: 7.98 },
      { rpm: 10000, torqueNm: 7.35 },
    ],
    gearMinSpeedKmh: [0, 15, 24, 34, 44],
    centerOfMassHeight: 0.61,
    centerOfMassRearDistance: 0.65,
    riderMass: 75,
    audio: "engine",
    pitch: 1.12,
    filter: 2300,
    mass: 110,
    braking: 0.86,
    wheelieAssist: 1.08,
  },
  {
    id: "caloi",
    engineBrake: { peakNm: 0.65, exponent: 1.4, response: 6 },
    name: "Vespa",
    note: "Dois tempos · transmissão automática",
    maxSpeed: 65 / 3.6,
    aerodynamicDrag: 0.0143,
    power: 0.68,
    wheelbase: 1.12,
    eyeHeight: 1.43,
    gears: 1,
    gearRatios: [2.8],
    finalDrive: 4.078995 * 57.5 / 65,
    wheelRadius: 0.268,
    idleRpm: 1500,
    stallRpm: 1000,
    clutchEngagementRpm: 1500,
    peakPowerRpm: 5500,
    redlineRpm: 6500,
    cutFrequencyHz: 11,
    torqueCurve: [
      { rpm: 1500, torqueNm: 2.2 },
      { rpm: 2600, torqueNm: 3.1 },
      { rpm: 3800, torqueNm: 5.5 },
      { rpm: 4800, torqueNm: 7.1 },
      { rpm: 5500, torqueNm: 7.0 },
      { rpm: 6000, torqueNm: 6.3 },
      { rpm: 6500, torqueNm: 5.65 },
    ],
    gearMinSpeedKmh: [0],
    centerOfMassHeight: 0.48,
    centerOfMassRearDistance: 0.54,
    riderMass: 75,
    audio: "moped",
    pitch: 1,
    filter: 2600,
    mass: 42,
    braking: 0.82,
    wheelieAssist: 1.55,
  },
];

// Initial game calibration; existing sound banks are temporary.
vehicles.push(
  {
    ...vehicles.find((v) => v.id === "sahara")!,
    id: "gsx750",
    name: "Suzuki GSX-R 750 2010",
    note: "750 cc · 4 cilindros · 6 marchas",
    maxSpeed: 299 / 3.6,
    aerodynamicDrag: .00047,
    mass: 190,
    power: 5.4,
    accelerationScale: 0.53,
    accelerationProfile: {
      low: 1.4,
      high: 0.761,
      transitionKmh: [100, 160],
    },
    braking: 1.12,
    wheelbase: 1.4,
    gearRatios: [2.79, 2.05, 1.71, 1.5, 1.35, 1.2],
    finalDrive: 4.62347598,
    idleRpm: 1300,
    peakPowerRpm: 12800,
    redlineRpm: 14000,
    // Stock sixth would reach 309 at redline. Limit it to 299 indicated.
    topGearLimitRpm: 13549,
    torqueCurve: [
      { rpm: 1300, torqueNm: 18 },
      { rpm: 5000, torqueNm: 42 },
      { rpm: 9000, torqueNm: 70 },
      { rpm: 11200, torqueNm: 85 },
      { rpm: 12800, torqueNm: 82 },
      { rpm: 14000, torqueNm: 65 },
    ],
    audio: "gsx750",
    pitch: 0.8,
    centerOfMassHeight: 0.57,
    centerOfMassRearDistance: 0.72,
    wheelieAssist: 0.5,
  },
  {
    ...vehicles.find((v) => v.id === "cg150")!,
    id: "twister",
    name: "Honda CB 300F Twister",
    note: "300 cc � 6 marchas",
    maxSpeed: 145 / 3.6,
    aerodynamicDrag: 0.002,
    mass: 153,
    power: 1.5,
    wheelbase: 1.39,
    gears: 6,
    gearRatios: [2.8, 1.8, 1.35, 1.19, 1.08, 0.99],
    finalDrive: 7.4,
    wheelRadius: 0.315,
    idleRpm: 1450,
    peakPowerRpm: 7500,
    redlineRpm: 9000,
    cutFrequencyHz: saharaTwisterCutHz,
    torqueCurve: [
      { rpm: 1400, torqueNm: 12 },
      { rpm: 4000, torqueNm: 22 },
      { rpm: 6500, torqueNm: 26 },
      { rpm: 7500, torqueNm: 24 },
      { rpm: 9000, torqueNm: 18 },
    ],
    gearMinSpeedKmh: [0, 12, 20, 30, 40, 50],
    audio: "twister",
    pitch: 1.06,
    braking: 1.04,
  },
  {
    ...vehicles.find((v) => v.id === "sahara")!,
    id: "r1200gs",
    name: "BMW R 1200 GS",
    note: "Boxer 1200 � 6 marchas",
    maxSpeed: 200 / 3.6,
    mass: 244,
    power: 3.6,
    braking: 1.1,
    wheelbase: 1.515,
    gears: 6,
    gearRatios: [2.38, 1.7, 1.3, 1.06, 0.94, 0.908],
    finalDrive: 5.6,
    idleRpm: 1200,
    peakPowerRpm: 7750,
    redlineRpm: 8500,
    torqueCurve: [
      { rpm: 1200, torqueNm: 45 },
      { rpm: 3000, torqueNm: 85 },
      { rpm: 6500, torqueNm: 115 },
      { rpm: 7750, torqueNm: 107 },
      { rpm: 8500, torqueNm: 85 },
    ],
    audio: "r1200gs",
    pitch: 0.8,
    stability: 1.3,
    wheelieAssist: 0.45,
    centerOfMassHeight: 0.65,
    centerOfMassRearDistance: 0.78,
  },
);
// 2023 CRF1100L, six-speed manual. Intermediate torque points are simulation estimates.
vehicles.push({
  ...vehicles.find(v=>v.id==="sahara")!,
  id:"africaTwin",name:"Honda CRF1100L Africa Twin 2023",
  note:"1.084 cc · bicilíndrica · 6 marchas · malas laterais",
  mass:226,wheelbase:1.575,maxSpeed:200/3.6,wheelRadius:.322,
  power:3.5,braking:1.12,stability:1.3,wheelieAssist:.4,aerodynamicDrag:.00235,
  gearRatios:[2.866,1.888,1.48,1.25,1.16,1.092],finalDrive:1.717*2.625,
  idleRpm:1200,peakPowerRpm:7500,redlineRpm:8500,
  torqueCurve:[{rpm:1200,torqueNm:45},{rpm:3000,torqueNm:80},{rpm:5000,torqueNm:94},
    {rpm:6250,torqueNm:105},{rpm:7500,torqueNm:75e3/(7500*Math.PI/30)},{rpm:8500,torqueNm:76}],
  centerOfMassHeight:.72,centerOfMassRearDistance:.79,audio:"africaTwin",pitch:1
});
// Trail bikes. Torque curves and final drives are tuned for gameplay.
vehicles.push({
  ...vehicles.find(v=>v.id==="sahara")!,
  id:"xt660r",name:"Yamaha XT 660R",audio:"xt660r",
  note:"660 cc · monocilíndrica · 5 marchas",
  mass:181,wheelbase:1.505,wheelRadius:.319,maxSpeed:175/3.6,
  power:2.7,stability:1.18,wheelieAssist:.55,aerodynamicDrag:.00185,
  gears:5,gearRatios:[2.5,1.625,1.15,.91,.76],finalDrive:6.8,
  gearMinSpeedKmh:[0,20,34,47,60],idleRpm:1400,peakPowerRpm:6000,redlineRpm:7500,
  engineBrake:{peakNm:17,exponent:1.1,response:5},
  torqueCurve:[{rpm:1400,torqueNm:25},{rpm:2500,torqueNm:46},{rpm:4000,torqueNm:56},
    {rpm:5250,torqueNm:60},{rpm:6000,torqueNm:56},{rpm:7500,torqueNm:42}],
  centerOfMassRearDistance:.75
},{
  ...vehicles.find(v=>v.id==="africaTwin")!,
  id:"tiger800",name:"Triumph Tiger 800",audio:"tiger800",
  note:"800 cc · tricilíndrica · 6 marchas",
  mass:215,wheelbase:1.53,wheelRadius:.347,maxSpeed:210/3.6,
  power:3.35,stability:1.27,aerodynamicDrag:.0021,
  gearRatios:[2.31,1.86,1.59,1.38,1.24,1.14],finalDrive:5.45,
  idleRpm:1250,peakPowerRpm:9300,redlineRpm:10000,
  engineBrake:{peakNm:15,exponent:1.15,response:5},
  torqueCurve:[{rpm:1250,torqueNm:31},{rpm:3000,torqueNm:55},{rpm:5500,torqueNm:70},
    {rpm:7850,torqueNm:79},{rpm:9300,torqueNm:72},{rpm:10000,torqueNm:63}],
  centerOfMassRearDistance:.76
});
// Enduro setup tuned for the game. Shares the Sahara's manual transmission logic.
vehicles.push({
  ...vehicles.find(v=>v.id==="sahara")!,
  id:"ktm450",name:"KTM 450 EXC",note:"450 cc · enduro · 6 marchas",
  mass:118,wheelbase:1.50,wheelRadius:.341,power:2.8,stability:1.05,
  gearRatios:[2.5,1.875,1.5,1.25,1.06,.90],finalDrive:8.1,
  idleRpm:1600,peakPowerRpm:8500,redlineRpm:9500,
  torqueCurve:[{rpm:1600,torqueNm:15},{rpm:3500,torqueNm:32},{rpm:6000,torqueNm:41},
    {rpm:8500,torqueNm:37},{rpm:9500,torqueNm:30}],
  centerOfMassHeight:.74,centerOfMassRearDistance:.75,audio:"ktm450"
});
// Competition gearing includes the primary reduction. Torque points are
// game calibration in N·m, independent of the shared single-cylinder audio.
export function motocross450(id:VehicleId){return id==='yz450f'||id==='crf450r'}
export type CompetitionBike='yz450f'|'crf450r'|'ktm450';
export function competitionBike(id:VehicleId):id is CompetitionBike{
  return motocross450(id)||id==='ktm450';
}
const mxBase={
  ...vehicles.find(v=>v.id==="ktm450")!,
  gears:5,gearMinSpeedKmh:[0,18,32,47,62],wheelbase:1.48,wheelRadius:.335,
  centerOfMassRearDistance:.74,maxSpeed:150/3.6,eyeHeight:1.61,
  clutchEngagementRpm:2400,stability:1.04,
};
vehicles.push({
  ...mxBase,id:"yz450f",name:"Yamaha YZ450F",note:"450 cc · 53,5 cv · motocross · 5 marchas · KYB",
  mass:109,power:2.95,gearRatios:[2.14,1.69,1.38,1.15,1],finalDrive:8,
  torqueCurve:[{rpm:1600,torqueNm:15},{rpm:3500,torqueNm:31},{rpm:6500,torqueNm:44.6},
    {rpm:8500,torqueNm:44.2},{rpm:9500,torqueNm:36}],
},{
  ...mxBase,id:"crf450r",name:"Honda CRF450R",note:"449,7 cc · 59 cv · motocross · 5 marchas · Showa",
  mass:108,power:3.1,gearRatios:[2.13,1.71,1.42,1.21,1.04],finalDrive:2.04*49/13,
  torqueCurve:[{rpm:1600,torqueNm:16},{rpm:3500,torqueNm:35},{rpm:7000,torqueNm:52.76},
    {rpm:8500,torqueNm:48.75},{rpm:9500,torqueNm:39}],
});
// Low saddle, forward controls and a broad low-RPM torque curve tuned for the game.
vehicles.push({
  ...vehicles.find(v=>v.id==="sahara")!,
  id:"harley",name:"Harley-Davidson Seventy-Two 2015",note:"1.202 cc · V-Twin · custom · 5 marchas",
  mass:253,wheelbase:1.525,wheelRadius:.297,eyeHeight:1.41,maxSpeed:175/3.6,
  power:3.05,stability:1.32,braking:1.04,wheelieAssist:.4,aerodynamicDrag:.00185,
  gears:5,gearRatios:[2.648,1.892,1.407,1.166,1.075],finalDrive:3.59,
  gearMinSpeedKmh:[0,18,32,47,64],idleRpm:1000,stallRpm:640,clutchEngagementRpm:1600,
  peakPowerRpm:5500,redlineRpm:6200,engineBrake:{peakNm:19,exponent:1.1,response:5},
  torqueCurve:[{rpm:1000,torqueNm:43},{rpm:2200,torqueNm:81},{rpm:3500,torqueNm:96},
    {rpm:4500,torqueNm:92},{rpm:5500,torqueNm:80},{rpm:6200,torqueNm:61}],
  centerOfMassHeight:.55,centerOfMassRearDistance:.69,audio:"harley",pitch:2**(-4/12)
});
vehicles.push({
  ...vehicles.find(v=>v.id==="sahara")!,
  id:"xj6",name:"Yamaha XJ6",note:"600 cc · 4 cilindros · naked · 6 marchas",
  mass:205,wheelbase:1.458,wheelRadius:.303,eyeHeight:1.50,maxSpeed:210/3.6,
  aerodynamicDrag:.00103,
  power:3.2,accelerationScale:.64,braking:1.08,stability:1.08,
  gearRatios:[2.846,1.947,1.556,1.333,1.19,1.083],finalDrive:5.7,
  idleRpm:1300,peakPowerRpm:10000,redlineRpm:11500,
  torqueCurve:[
    {rpm:1300,torqueNm:13},{rpm:4000,torqueNm:39},{rpm:6500,torqueNm:51},
    {rpm:8500,torqueNm:59},{rpm:10000,torqueNm:56},{rpm:11500,torqueNm:42}
  ],
  centerOfMassHeight:.57,centerOfMassRearDistance:.72,wheelieAssist:.45,
  audio:"xj6",pitch:1
});
vehicles.push({
  ...vehicles.find(v=>v.id==="sahara")!,
  id:"r15",name:"Yamaha YZF-R15",note:"155 cc · monocilíndrica · esportiva · 6 marchas",
  mass:141,wheelbase:1.325,wheelRadius:.2955,eyeHeight:1.39,maxSpeed:150/3.6,
  power:2.05,accelerationScale:1,braking:1.04,stability:1.03,
  gearRatios:[2.833,1.875,1.364,1.143,.957,.84],finalDrive:9.72,
  gearMinSpeedKmh:[0,16,27,38,49,59],
  idleRpm:1500,peakPowerRpm:10000,redlineRpm:11000,
  torqueCurve:[
    {rpm:1500,torqueNm:6.5},{rpm:4000,torqueNm:14},{rpm:6500,torqueNm:17.6},
    {rpm:8500,torqueNm:19.8},{rpm:10000,torqueNm:18},{rpm:11000,torqueNm:14.8}
  ],
  engineBrake:{peakNm:6,exponent:1.15,response:5},
  centerOfMassHeight:.54,centerOfMassRearDistance:.67,wheelieAssist:.69,
  audio:"r15",pitch:1
});
const cub = vehicles.find(v=>v.id==="cub")!;
vehicles.push({
  ...cub,
  // The Biz retains its original cutoff, torque curve and standard tuck drag.
  redlineRpm:8500,torqueCurve:cub.torqueCurve.filter(point=>point.rpm<=8500).map(point=>{
    if(point.rpm===5000)return {rpm:5000,torqueNm:10};
    if(point.rpm===6250)return {rpm:6250,torqueNm:10.4};
    return point;
  }),
  aerodynamicDrag:0.0032,tuckDragReduction:undefined,
  id:"biz",name:"Honda Biz 125 2018",note:"125 cc · semiautomática · 4 marchas",
  mass:100,wheelbase:1.272,wheelRadius:.252,eyeHeight:1.46,maxSpeed:105/3.6,
  gearRatios:[2.5,1.55,1.15,.953],
  finalDrive:8.42,centerOfMassRearDistance:.64,braking:.9,
  audio:"engine",pitch:1,filter:3000
});
// 2026 Brazilian model. Ratios include primary reduction in finalDrive.
vehicles.push({
  ...vehicles.find(v=>v.id==="tiger800")!,
  id:"tiger660",name:"Triumph Tiger Sport 660",audio:"tiger660",
  note:"660 cc · tricilíndrica · 95 cv · 6 marchas · 2026",
  mass:211,wheelbase:1.42,wheelRadius:.315,maxSpeed:210/3.6,eyeHeight:1.51,
  power:3.25,accelerationScale:.79,stability:1.21,aerodynamicDrag:.00155,
  gearRatios:[2.89,2.09,1.6,1.328,1.142,1],finalDrive:6.75,
  idleRpm:1300,peakPowerRpm:11250,redlineRpm:12000,
  torqueCurve:[{rpm:1300,torqueNm:26},{rpm:3500,torqueNm:48},{rpm:6000,torqueNm:61},
    {rpm:8250,torqueNm:68},{rpm:11250,torqueNm:59.3},{rpm:12000,torqueNm:53}],
  centerOfMassHeight:.64,centerOfMassRearDistance:.71
});
// Gameplay tune for the single-cab pickup.
vehicles.push({
  ...vehicles.find(v=>v.id==="pop")!,
  id:"saveiro",audio:"saveiro",name:"Volkswagen Saveiro Robust 1.6",note:"2022 · Cabine simples · 1 passageiro · 2 motos na caçamba",
  mass:1050,wheelbase:2.752,wheelRadius:.298,maxSpeed:176/3.6,eyeHeight:1.21,
  gears:5,gearRatios:[3.455,1.944,1.286,.969,.805],finalDrive:4.95,
  gearMinSpeedKmh:[0,14,28,44,58],idleRpm:850,stallRpm:550,clutchEngagementRpm:1550,
  peakPowerRpm:5600,redlineRpm:6500,engineBrake:{peakNm:26,exponent:1.15,response:5},
  torqueCurve:[{rpm:850,torqueNm:98},{rpm:2000,torqueNm:135},{rpm:4000,torqueNm:155},
    {rpm:5600,torqueNm:130},{rpm:6500,torqueNm:101}],
  centerOfMassHeight:.54,centerOfMassRearDistance:1.53,power:3.2,braking:1.1,
  accelerationScale:.76,stability:1.65,aerodynamicDrag:.00065,tuckDragReduction:0,
  pitch:1,filter:8500,wheelieAssist:0
});
export const getVehicle = (id: string) =>
  vehicles.find((v) => v.id === id) || vehicles.find((v) => v.id === "pop")!;

// Twister and XJ6 use the available ABS versions in the game.
export const frontAbsModels:ReadonlySet<VehicleId>=new Set(['saveiro','tiger660','tiger800','sahara','africaTwin','r1200gs','twister','r15','xj6']);

// Fuel and freight use the original reference speeds shared with the database.
export function economySpeed(spec:VehicleSpec){
 return spec.id==='caloi'?57.5/3.6:spec.id==='urban'?92/3.6:spec.id==='pop'?91.53/3.6:spec.maxSpeed;
}
