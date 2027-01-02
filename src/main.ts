import {portrait} from './license-portrait';
import {recordPoints,license} from './license';
import {blocked as storyBlocked,overlapsHeight as storyHeight} from './obstacle';
import {createStory} from './sunday-story';
import {mountMotocross} from './motocross-event';
import './motocross.css';
import {destinations} from './sunday-world';
import {timeOfDay} from './world-clock';
import {schoolDoor} from './driving-school';
import {schoolRide,schoolYellow,markSchoolBike,returnToSchool} from './school-bike';
import {schoolView} from './school-view';
import {enforcementSites,placeRadars,activeRadar,radarCapture,isDriver} from './radars';
import {radarView} from './radar-view';
import {penalty,policeReasons,type Ticket} from './fines';
import {saveRadarPhoto} from './radar-photos';
import {checkpointSites,TrafficStop,witness,type Order} from './police';
import {policeView} from './police-view';
import {eyelids,deprivation,recoveryHome,recoverFromExhaustion,sleepiness} from './fatigue';
import {camping} from './camping';
import {campView} from './camp-view';
import {advanceNeeds,chairRest,needs,tired} from './needs';
import {createRider} from './rider';
import type {HandLevers} from './rider-hand';
import {CabinPassenger} from './cabin-passenger';
import {showBed} from './pickup-bed';
import {hideVehicle,ParkedBikes} from './parked-bikes';
import {bedCapacity,move,inBay,lots,onProperty,type Fleet,type Request as ParkingRequest} from './parking.mjs';
import {openTow,towOffer,towArrival,towBlock} from './towing';
import {payTravel,requireTravelDestination,travelArrival,travelBlock,travelFare} from './fast-travel';
import {chargeTransport,insured,impounded,week,isMotorcycle,ledger,overdueBikes,advanceCalendar,dateLabel,initial,nextDue,today} from './finance';
import {dayMs,startTime,worldTimeAt} from './world-clock';
import {ownsHome} from "./real-estate";
import {blocked} from './obstacle';
import {WashJet,washStation} from './wash-jet';
import {activeColors,helmetId,selectHelmet,backpackFor,outfits,helmets} from './outfits';
import {mountOutfitMenu} from './outfit-menu';
import {localJacketTexture} from './jacket-print';
import {TrafficView} from './traffic-view';
import {defaultTrafficDensity,isTrafficDensity} from './traffic-density.mjs';
import {qualityPresets,pixelRatioFor,AdaptiveResolution} from './graphics-quality';
import { PerformancePanel } from "./performance-panel";
import { routeRibbon } from "./route-ribbon";
import { accumulateWear, type WearDelta } from "./mechanical-wear";
import { Navigation } from "./navigation";
import { worldMap } from "./world-map";
import { minimapView } from "./minimap";
import {basins,railSpan,shoreline} from './interior-terrain';
import {reservoirBridge} from './reservoir-bridge';
import {besideTrack,dam} from './alem-da-rodovia';
import { CrashView } from "./crash-view";
import { OnFoot } from "./on-foot";
import { GAS_PRICE, RESERVE_RATIO, capacities, formatLiters, fuelCents, pumpCents, pumpQuote } from "./fuel";
import { beamIndicator } from "./instruments";
import { RoadEvents } from "./road-events";
import { destination } from "./adventures";
import { criticalCondition, carriedKg, recordJobFall } from "./career";
import { makeDeliveryMarker } from "./delivery-marker";
import { type Career, cash, repossess, openCareer, equipment, target, awardCub } from "./career";
import { careerUI } from "./career-ui";
import { Roadside } from "./roadside";
import { inWashBay, loadDirt, rainRinse, roadGrime, saveDirt, WashPass } from "./bike-dirt";
import { DayCycle } from "./day-cycle";
import { Rain } from "./rain";
import type { WeatherPreview } from "./weather";
import { applyBikePose } from "./bike-pose";
import { cameraControlNames, cameraControls, cameraValue, firstPersonControls, loadBikeCameraPreferences, saveBikeCameraPreferences, type FirstPersonControl } from "./camera-preferences";
import { coastalBlend } from "./coast";
import { loadColors, applyBikeColor } from "./paint";
import {RideEffects,motionAmount,shaftAmount} from './ride-effects';
import {biomeAt} from './biomes';
import {bikeContact,puddleOrigin} from './weather-materials';
import { makeSky, configureShadows, enableShadows, configureWorldColors } from "./graphics";
import "./phone.css";
import {candidates,lent} from './carrier';
import {CourierRoutes} from './courier-route';
import {warmCourier} from './courier-view';
import {forecast,mountPhone} from "./phone";
import {bindRoomInvite} from "./room-invite";
import {updateSignLight} from './reflective-sign';
import * as T from "three";
import { makeWorldProgressively, obstacles } from "./world";
import { createBike, disposeBike } from "./vehicle-models";
import { vehicles, motocross450, competitionBike, getVehicle, type VehicleId } from "./vehicles";
import {hasPedal} from './battery';
import {Ignition} from "./ignition";
import { bumpSpeed,safeToStart } from "./starter";
import { Controller, touchSteering } from "./input";
import { AeroPostureControl, manualPosture } from "./aero-posture-control";
import { Ride, CruiseControl, automaticTuckInput } from "./riding";
import { BODY_TUNING } from "./body-control";
import {RenderView} from "./render-cells";
import { FollowCamera } from "./camera";
import {
  RearViewMirror,updateRearViewCamera,
  assignLocalBikeLayer,
  enableLocalBikeLayer,
} from "./rear-view-mirror";
import {wheelSpin} from './tyre-audio';
import { TireParticles } from "./tire-particles";
import { forestStream } from "./forest-stream";
import { Sound } from "./audio";
import { footLanded } from "./street-audio";
import {bindAudioSettings} from './audio-settings';
import { ExplorationProgress, mountExplorationPanel } from "./exploration";
import { load, save } from "./persistence";
import {
  pois,
  surface,
  ground,
  height as terrainHeight,
  LOOKOUT,
  stations,
  road,
  roadLength,
  nearestRoute,
  nearestTravelRoute,
  routes,
  bridges,
  specials,
  waterSurfaceAt,
} from "./terrain";
import { RideNetwork, type RideCheckpoint } from "./network";
import {oilLamp,oilVisuals} from './oil-visuals';
import {applyBattery,batteryRate,type Battery} from './battery';
import {wearPlug,PlugUsage} from './plug';
import {consumeOil,oilEffects,oilMotorWear} from './oil';
import {editMaintenance} from './career';
import { currentOwner,localProgress } from "./save-store";
import {plate} from './license';
import { validateSoloPosition } from "./save-schema";
import { reconnectDialog } from "./reconnect-dialog";
import { RemoteRiders } from "./remote-riders";
import { assistanceUi } from "./assistance-ui";
import type { AssistanceFrame,AssistanceReceipt } from "./network";
import { assistanceVersion } from "./assistance-rules.mjs";
import { horizons, interior, river, BRISA_VIADUCT, brisaPortoEntrance } from "./map-layout";
import { mountInterface,roomDetails } from "./interface";
import { mountCloudMenu } from "./cloud-menu";
import { accountChangeBlock } from "./cloud-progress";
import {
  CarameloMission,
  CARAMELOS_POSITIONS,
  CARAMELO_PET_TUNING,
  createCarameloPet,
} from "./caramelos-mission";
export async function boot(progress:(value:number)=>void,audio?:AudioContext,firstPerson=false,schoolResult:string|null=null,assetStart=performance.now(),online=false) {
  mountInterface();
  const performancePanel = new PerformancePanel();
  (document.getElementById("start") as HTMLButtonElement).disabled = true;
  const el = (id: string) => document.getElementById(id)!;
  const touchInputs = {
    starter: false,
    drift: false,
    push: false,
    horn: false,
    forward: false,
    back: false,
    clutch: false,
    throttle: false,
    brake: false,
    left: false,
    right: false,
    refuel: false,
  };
  const touchControls = document.createElement("div");
  touchControls.id = "touch-controls";
  touchControls.innerHTML =
    '<div class="touch-steering"><button type="button" data-touch="left" aria-label="Virar à esquerda">◀</button><button type="button" data-touch="right" aria-label="Virar à direita">▶</button></div><div class="touch-body"><button type="button" data-touch="clutch" aria-label="Segurar a embreagem">EMB</button><button type="button" data-touch="forward" aria-label="Inclinar corpo para frente">&#8597;</button><button type="button" data-touch="back" aria-label="Inclinar corpo para trás">&#8595;</button></div><div class="touch-utilities"><button type="button" data-touch="push" aria-label="Empurrar para trás">Ré</button><button type="button" data-touch="drift" aria-label="Segurar freio traseiro">Derrapar</button><button type="button" data-touch="refuel" aria-label="Abastecer" class="hidden">⛽</button><button type="button" data-touch-action="collect" aria-label="Encontrar caramelo" class="hidden">🐕</button></div><div class="touch-engine"><button type="button" data-touch="starter" aria-label="Toque para colocar ou retirar a chave. Segure para dar partida">Chave</button></div><div class="touch-beam"><button type="button" data-touch-action="beam" aria-label="Farol alto" aria-pressed="false">Baixo</button></div><div class="touch-left-extras"><button type="button" data-touch="horn" aria-label="Buzinar">H</button><button type="button" data-touch-action="cruise" aria-label="Ativar controle de cruzeiro" class="cruise-control-button">CRZ</button></div><div class="touch-camera"><button type="button" data-touch-action="camera" aria-label="Alternar câmera">◉</button></div><div class="touch-pedals"><button type="button" data-touch="brake" aria-label="Frear">FREIO</button><button type="button" data-touch="throttle" aria-label="Acelerar">ACELERAR</button></div><div id="touch-shifts" class="touch-shifts hidden"><button type="button" data-touch-action="shift-down" aria-label="Reduzir marcha">−</button><button type="button" data-touch-action="shift-up" aria-label="Subir marcha">+</button></div>';
  document.body.appendChild(touchControls);
  let washInput: "keyboard" | "gamepad" | undefined;
  const clearTouchInputs = () => {
    washInput = undefined;
    cancelBeamPress();
    touchInputs.starter = false;
    touchInputs.horn = false;
    touchInputs.forward = false;
    touchInputs.back = false;
    touchInputs.clutch = false;
    touchInputs.throttle = false;
    touchInputs.brake = false;
    touchInputs.left = false;
    touchInputs.right = false;
    touchInputs.refuel = false;
    touchInputs.push = false;
    touchInputs.drift = false;
    touchControls
      .querySelectorAll(".pressed")
      .forEach((button) => button.classList.remove("pressed"));
  };
  function createRenderer() {
    try {
      return new T.WebGLRenderer({
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      try {
        return new T.WebGLRenderer({
          antialias: false,
          powerPreference: "default",
        });
      } catch {
        throw new Error("WebGL unavailable");
      }
    }
  }
  progress(22);
  const settings=load();
  const scene = new T.Scene();
  const washJet=new WashJet(scene),washPass=new WashPass();
  scene.background = new T.Color(0xd2ded3);
  scene.fog = new T.Fog(0xd2ded3, 150, 780);
  const renderer = createRenderer();
  const viewportSize=new T.Vector2();
  function sizeCanvas(scale=1){
    const q=settings.quality;
    const preset=qualityPresets[q==='personalizado'?'medio':q];
    const target=preset.pixelRatio*(q==='personalizado'?settings.customPixelRatio:1);
    const ratio=pixelRatioFor(innerWidth,innerHeight,devicePixelRatio,target,scale);
    renderer.getSize(viewportSize);
    if(viewportSize.x===innerWidth&&viewportSize.y===innerHeight&&renderer.getPixelRatio()===ratio)return;
    // setSize followed by setPixelRatio reallocates the multisampled buffer twice.
    renderer.setDrawingBufferSize(innerWidth,innerHeight,ratio);
    renderer.domElement.style.width=innerWidth+'px';
    renderer.domElement.style.height=innerHeight+'px';
  }
  sizeCanvas();
  renderer.outputColorSpace = T.SRGBColorSpace;
  configureWorldColors(renderer);
  renderer.toneMappingExposure = 0.95;
  el("scene").appendChild(renderer.domElement);
  const ambientLight = new T.HemisphereLight(0xd5e7f2, 0x73835c, 0.85);
  scene.add(ambientLight);
  const sun = new T.DirectionalLight(0xffe0b5, 2.5);
  sun.position.set(-70, 140, 80);
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -45;
  sun.shadow.camera.right = 45;
  sun.shadow.camera.top = 45;
  sun.shadow.camera.bottom = -45;
  sun.shadow.camera.near = 0.1;
  sun.shadow.camera.far = 300;
  sun.shadow.bias = -0.001;
  scene.add(sun, sun.target);
  let batches=0;
  const world = await makeWorldProgressively(scene, () => {
      batches++;
      progress(25+Math.floor(26*(1-Math.exp(-batches/24))));
    }),
    sky = makeSky(scene),
    dayCycle = new DayCycle(scene, sun, ambientLight, sky, terrainHeight);
  const rain = new Rain(scene,[...world.homes,...stations.map(s=>{
    const near=nearestRoute(s.x,s.z);
    return {x:s.x,z:s.z,angle:Math.atan2(s.x-near.x,s.z-near.z)};
  })]);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const career = openCareer();
  const eyes=eyelids();
  let needsSeconds=0,seatedSeconds=0;
  let roomConnectedPlayers:number|undefined;
  let fatiguePaused=false;
  let roomChanged=()=>{};
  function flushNeeds(pauseFatigue=fatiguePaused){
    if(needsSeconds<=0)return;
    const seconds=needsSeconds,rest=seatedSeconds;
    needsSeconds=seatedSeconds=0;
    try{
      career.changeNow(s=>{advanceCalendar(s,seconds);advanceNeeds(needs(s),seconds,pauseFatigue);chairRest(needs(s),rest)});
    }
    catch{notify('Falha ao salvar necessidades')}
  }
  world.setHomeAccess(index=>ownsHome(career.state,index));
  const bikeColors = loadColors(),
    dirtLevels = loadDirt();
  const testVehicle = import.meta.env.DEV
    ? vehicles.find(bike => bike.id === new URLSearchParams(location.search).get("vehicle"))
    : undefined;
  if (testVehicle) settings.vehicle = testVehicle.id;
  else if (!career.state.owned.includes(settings.vehicle)||lent(career.state,settings.vehicle))
    settings.vehicle = career.state.owned.find(id=>!lent(career.state,id))??career.state.owned[0];
  let highBeam=false,headlightOn=false;
  type BeamSource = "key" | "touch" | "pad";
  let beamPress:BeamSource|undefined;
  let beamTimer:number|undefined;
  const beamButton=touchControls.querySelector<HTMLButtonElement>('[data-touch-action="beam"]')!;
  function setBeam(high:boolean,id=settings.vehicle){
    beamButton.disabled=motocross450(id);
    if(beamButton.disabled)headlightOn=false;
    highBeam=high&&!beamButton.disabled;
    beamButton.textContent=headlightOn?(high?"Alto":"Baixo"):"Apagado";
    beamButton.setAttribute("aria-pressed",String(headlightOn));
  }
  function canUseBeam(){return !beamButton.disabled&&playing&&foot.riding&&!ride.fallen}
  function cancelBeamPress(){
    window.clearTimeout(beamTimer);
    beamTimer=undefined;
    beamPress=undefined;
  }
  function startBeamPress(source:BeamSource){
    if(beamPress||!canUseBeam())return;
    beamPress=source;
    beamTimer=window.setTimeout(()=>{
      beamTimer=undefined;
      if(!canUseBeam())return;
      headlightOn=!headlightOn;
      setBeam(highBeam);
      notify(headlightOn?"Farol ligado":"Farol desligado");
    },450);
  }
  function releaseBeamPress(source:BeamSource){
    if(beamPress!==source)return;
    const shortPress=beamTimer!==undefined;
    cancelBeamPress();
    if(shortPress&&headlightOn&&canUseBeam())setBeam(!highBeam);
  }
  setBeam(false);
  progress(54);
  const profileId=localProgress().read().progressId;
  const registration=(id:VehicleId)=>competitionBike(id)?undefined:plate(profileId,id);
  let ignition=new Ignition();
  let bike = createBike(settings.vehicle,registration(settings.vehicle));
  bike.dirt.value = dirtLevels[settings.vehicle];
  bike.riderRig.clothingDirt.value=localProgress().read().data.clothingDirt??0;
  bike.riderRig.setFemale(settings.femaleRider);
  bike.riderRig.setFullFace(settings.fullFace,settings.trailHelmet,settings.jetHelmet,settings.stormHelmet);
  function dressLocalRider(rig=bike.riderRig) {
    rig.setOutfit(settings.parts,activeColors(settings),settings.skinTone,
      settings.parts.top==='couro'?localJacketTexture():undefined);
  }
  dressLocalRider();
  assignLocalBikeLayer(bike.root);
  applyBikeColor(bike, bikeColors[settings.vehicle]);
  enableShadows(bike.root,.2);
  scene.add(bike.root);
  let ride = new Ride();
  let personal:{bike:typeof bike;ride:Ride;stored:boolean}|undefined;
  let friendBike:{color?:string;ignition:Ignition;light:boolean;beam:boolean}|undefined;
  let lentHere=false;
  const camera = new FollowCamera(obstacles),
    sound = new Sound(),
    controller = new Controller();
  enableLocalBikeLayer(camera.camera);
  sound.ctx=audio;
  const playShift=()=>{if(playing&&!document.hidden&&!foot.stored)sound.gearShift()};
  ride.engine.onGearShift=playShift;
  ride.spec = getVehicle(settings.vehicle);
  ride.engine.stop();
  sound.vehicle = settings.vehicle;
  let playing = false,
    started = false,
    last = performance.now(),
    accumulator = 0,
    throttle = 0;
  const cruise = new CruiseControl();
  const keys = new Set<string>();
  const aeroPosture = new AeroPostureControl();
  let rearBrakeTuckContext = false;
  let wheelieDebugTimer = 0,
    fallEventHandled = false;
  const wheelieDebugEnabled =
    import.meta.env.DEV &&
    new URLSearchParams(location.search).get("debug-wheelie") === "1";
  const foot = new OnFoot();
  const crashView = new CrashView();
  const person = () =>
    crashView.active && ride.crash?.rider
      ? ride.crash.rider.position
      : foot.riding
        ? ride
        : foot;
  const rearMirror = new RearViewMirror(renderer, el("rear-mirror"), {
    enabled: settings.rearMirror,
    fps: settings.rearMirrorFps,
    width: settings.rearMirrorWidth,
  });
  const showOil=oilVisuals(scene);
  const tireParticles = new TireParticles(scene);
  const stream = forestStream(scene,world.waters);
  tireParticles.points.layers.set(1);
  let explorationWasPlaying = false;
  const exploration = new ExplorationProgress(pois),
    explorationPanel = mountExplorationPanel(
      pois,
      exploration,
      () => {
        explorationWasPlaying = playing;
        if (playing) {
          pause();
          el("panel").classList.add("hidden");
        }
      },
      () => {
        keys.clear();
        if (explorationWasPlaying && !document.hidden) resume();
      },
    );
  const caramelosMission = new CarameloMission();
  const missionStatus = document.createElement("div");
  missionStatus.className = "mission-panel";
  missionStatus.innerHTML =
    '<span>CARAMELOS</span><strong id="caramelos-count"></strong><small id="caramelos-remaining"></small>';
  document.querySelector("footer")?.appendChild(missionStatus);
  const missionInteraction = document.createElement("button");
  missionInteraction.id = "mission-interaction";
  missionInteraction.className = "mission-interaction hidden";
  missionInteraction.type = "button";
  missionInteraction.textContent = "Encontrar caramelo · F / A / ✕";
  document.body.appendChild(missionInteraction);
  const worldCaramelos = new Map(
    CARAMELOS_POSITIONS.map((spot) => {
      const anchor = new T.Group();
      anchor.name = `${spot.id}-anchor`;
      anchor.position.set(spot.x, ground(spot.x, spot.z), spot.z);
      anchor.scale.setScalar(CARAMELO_PET_TUNING.scale);
      scene.add(anchor);
      const pet = createCarameloPet(anchor);
      pet.setUnlocked(!caramelosMission.hasSpot(spot.id));
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 96;
      const context = canvas.getContext("2d")!;
      context.fillStyle = "#edce92";
      context.beginPath();
      context.arc(48, 48, 42, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = "#24453f";
      context.font = "bold 64px sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText("!", 48, 50);
      const texture = new T.CanvasTexture(canvas),
        marker = new T.Sprite(
          new T.SpriteMaterial({
            map: texture,
            transparent: true,
            depthTest: true,
          }),
        );
      marker.name = `${spot.id}-hint`;
      marker.position.y = 1;
      marker.scale.set(0.46, 0.46, 1);
      marker.visible =
        !caramelosMission.hasSpot(spot.id) &&
        (settings.carameloMapMode === "easy" ||
          caramelosMission.isDiscovered(spot.id));
      anchor.add(marker);
      return [spot.id, { anchor, pet, marker }] as const;
    }),
  );
  bike.pet.setUnlocked(career.state.pet && caramelosMission.petUnlocked);
  let nearbyCaramelo: string | undefined;
  function updateMissionHud() {
    missionStatus.classList.toggle("hidden", caramelosMission.complete);
    if (caramelosMission.complete) return;
    const found = caramelosMission.foundCount,
      remaining = caramelosMission.total - found;
    el("caramelos-count").textContent =
      `${found} encontrado${found === 1 ? "" : "s"}`;
    el("caramelos-remaining").textContent =
      `Falta${remaining === 1 ? "" : "m"} ${remaining}`;
  }
  updateMissionHud();
  if (import.meta.env.DEV) {
    const q = new URLSearchParams(location.search).get("quality");
    if (q === "ultra-baixo" || q === "baixo" || q === "medio" || q === "alto") {
      settings.quality = q;
      const preset=qualityPresets[q];
      rearMirror.setConfiguration({width:settings.rearMirrorWidth=preset.mirrorWidth,fps:settings.rearMirrorFps=preset.mirrorFps});
    }
  }
  ride.fuel.bind(career);
  function flushLocalProgress(){
    flushNeeds();
    saveTravel();
    ride.fuel.saveNow();
    saveDirt(dirtLevels,bike.riderRig.clothingDirt.value);
    for (const id of pendingWear.keys()) saveWear(id, true);
  }
  const remoteRiders = new RemoteRiders(scene);
  let previousGear=ride.gear;
  remoteRiders.trace=performancePanel.enabled?event=>performancePanel.mark(event):undefined;
  sound.trace=performancePanel.enabled?event=>performancePanel.mark(event):undefined;
  const audioReady=sound.prepare().catch(()=>{el('audio-status').textContent='Áudio indisponível. Recarregue para tentar novamente.'});
  let onlineReady:Promise<void>|undefined;
  function prepareOnline(){
    return onlineReady??=(async()=>{
      const stage=new T.Group();
      const release=await remoteRiders.prepare(stage);
      try{
        await renderer.compileAsync(stage,camera.camera,scene);
        scene.add(stage);
        warmDraw(stage);
      }finally{scene.remove(stage);release()}
      await waitForDraws();
    })();
  }
  const traffic=new TrafficView(scene,()=>sound.courierHorn(),()=>person());
  const previewQuery=new URLSearchParams(location.search);
  const mirrorPreview=import.meta.env.DEV&&["first","firstdown","model"].includes(previewQuery.get("inspect")??"");
  const trafficPreview=import.meta.env.DEV&&(previewQuery.get("inspect")==="trafego"||
    (["viaduto-brisa","ponte-barragem"].includes(previewQuery.get("inspect")??"")&&previewQuery.get("traffic")==="on"));
  let soloTrafficEnabled=settings.soloTraffic||trafficPreview;
  let soloTraffic:import('./solo-traffic.mjs').SoloTraffic|undefined;
  let soloLoad:AbortController|undefined;
  function clearTraffic(){
    soloLoad?.abort();
    soloLoad=undefined;
    soloTraffic=undefined;
    traffic.clear();
  }
  function startSoloTraffic(){
    if(soloLoad)return;
    const request=soloLoad=new AbortController();
    return import('./solo-traffic.mjs').then(m=>m.loadSoloTraffic(request.signal,settings.soloTrafficDensity)).then(simulation=>{
      if(!request.signal.aborted)soloTraffic=simulation;
    }).catch(()=>{
      if(!request.signal.aborted)notify("Não foi possível carregar o tráfego. Volte ao menu para tentar novamente.");
    });
  }
  function clearCanceledFreight(canceled:typeof career.state.job) {
    if (!canceled) return;
    ride.cargoLoad = 0;
    const site = target(canceled);
    if (gps.manual?.x === site.x && gps.manual.z === site.z) gps.cancel();
    syncGps();
    chart.clearDestination(site);
    updateDeliveryMarker(null, performance.now());
    roadLife.clearFreight();
  }
  let onlinePosition=false;
  let lastOnlinePosition:ReturnType<OnFoot['snapshot']>|undefined;
  const setRoomInvite=bindRoomInvite(el);
  const network:RideNetwork = new RideNetwork({
    bayBlocked:(x,z)=>{
      if(foot.stored||Math.hypot(ride.x-x,ride.z-z)>10)return;
      ride.x=x;ride.z=z;ride.speed=0;ride.contact();
      notify('Vaga ocupada por outro jogador.');
    },
    haul:r=>{
      try{
        if(career.state.finance?.parking?.receipt?.key!==r.key)career.changeNow(s=>chargeTransport(s,r));
        return true;
      }catch{notify('Não foi possível confirmar o transporte.');return false}
    },
    sessionChanged: scope => clearCanceledFreight(career.switchFreightSession(scope)),
    checkpoint: ():RideCheckpoint => {
      const id=settings.vehicle, gear=equipment(career.state,id), wear=pendingWear.get(id);
      const job=career.state.job;
      return {fuel:(personal?.ride??ride).fuel.get(id),condition:{
        motor:Math.max(0,gear.motor-(wear?.motor??0)),freios:Math.max(0,gear.freios-(wear?.freios??0)),
        pneus:Math.max(0,gear.pneus-(wear?.pneus??0)),forkCondition:Math.max(0,(gear.forkCondition??100)-(wear?.fork??0)),
      },job:job?{id:job.id,pickup:job.pickup,kg:carriedKg(job,id)}:null};
    },
    recovery: value => {
      if(value){
        career.interruptFreight();
        if(playing)pause();
        sound.update(0,ride.gear,0,true);
        // Close underlying purchase/map dialogs. Their resume callbacks are gated below.
        document.querySelectorAll<HTMLDialogElement>('dialog[open]:not([aria-labelledby="recovery-title"])').forEach(dialog=>dialog.close());
      }
      showRecovery();
    },
    roomPlayers: connectedCount => {
      const paused=network.active&&(connectedCount===undefined||connectedCount>=2);
      const changed=paused!==fatiguePaused;
      if(changed){
        flushNeeds();
        fatiguePaused=paused;
        if(paused)eyes.cancel();
      }
      roomConnectedPlayers=connectedCount;
      if(changed)roomChanged();
    },
    traffic:packet=>traffic.receive(packet),
    impact:event=>{if(foot.riding && !ride.fallen)ride.applyTrafficImpact(event);},
    clearTraffic,
    carpoolNotice: notify,
    carpool: (driverId, walker, delivered) => {
      keys.clear();
      clearTouchInputs();
      camera.initialized = false;
      if (driverId) {
        foot.stride = 0;
      } else {
        if(delivered){
          ride.x=delivered.x;ride.z=delivered.z;ride.heading=delivered.heading;
          ride.y=ground(ride.x,ride.z);ride.speed=0;ride.engine.stop();ride.contact();
        }
        foot.disembark(walker?.x ?? foot.x, walker?.z ?? foot.z, walker?.heading ?? foot.heading, nearbyObstacles(),walker?.y ?? foot.y);
      }
    },
    roads: (events) => roadEvents.sync(events, person(), destination(career.state),network.clock),
    horn: (id) => {
      if (!document.hidden) sound.remoteHorn(id);
    },
    status: (text) => {
      el("online-status").textContent = text;
      if (network.active) el("connection-badge").textContent = text;
    },
    welcome: (state, code, _member, checkpoint, resumed) => {
      if(personal)training.cancel();
      onlinePosition=true;
      network.impound(career.state.owned.filter(id=>impounded(career.state,id)));
      foot.stored=impounded(career.state,state.vehicleId)||network.parking.find(p=>p.owner===_member)?.active===null;
      if(resumed)clearCanceledFreight(career.verifyResumedFreight(checkpoint?.job,state.vehicleId));
      foot.reset();
      roadEvents.clear();
      network.horn(hornHeld);
      if(!resumed || settings.vehicle!==state.vehicleId)chooseVehicle(state.vehicleId);
      if(foot.stored){ride.engine.stop();headlightOn=false}
      if(resumed && checkpoint && career.state.owned.includes(state.vehicleId)){
        // A stale checkpoint must never refund consumed fuel, wear, or purchases.
        ride.fuel.saveNow();saveWear(state.vehicleId,true);
        const fuel=Math.min(ride.fuel.get(state.vehicleId),checkpoint.fuel);
        career.changeNow(s=>{
          (s.tanks??={})[state.vehicleId]=fuel;
          const gear=equipment(s,state.vehicleId);
          for(const key of ['motor','freios','pneus','forkCondition'] as const)
            gear[key]=Math.min(gear[key]??100,checkpoint.condition[key]);
        });
        refreshCareer();
      }
      network.passengerOf=undefined;network.hasPassenger=false;
      ride.x = state.x;
      ride.y = state.y;
      ride.z = state.z;
      ride.heading = state.heading;
      ride.speed = 0;
      ride.steer=state.steer;ride.lean=state.lean;
      ride.fallen = !!state.fallen;
      if(!ride.fallen){ride.crash=undefined;crashView.reset();fallEventHandled=false}
      ride.wheelie = ride.fallen
        ? (state.wheelie ?? BODY_TUNING.loopOutAngle)
        : 0;
      ride.contact();
      if(resumed){
        if(state.gear!==undefined)ride.gear=state.gear;
        if(ride.fallen || !state.rpm || ride.fuel.get(ride.spec.id)<=0 || ride.equipment.motor<=0)
          ride.engine.stop();
        else {ride.engine.ignition='running';ride.engine.rpm=ride.spec.idleRpm}
        ride.cargoLoad=carriedKg(career.state.job,ride.spec.id);
      }
      camera.initialized = false;
      if (state.walker) {
        const w = state.walker;
        foot.restore(
          ride,
          {
            id: ride.spec.id,
            bx: ride.x,
            by: ride.y,
            bz: ride.z,
            bh: ride.heading,
            engineRunning: !state.fallen && (state.rpm ?? 0) > 0,
            walking: true,
            x: w.x,
            y: w.y,
            z: w.z,
            side: w.side,
          },
          obstacles,
        );
        foot.heading=w.heading;
      }
      if(foot.stored&&foot.riding)foot.disembark(state.x,state.z-1.15,0,obstacles,state.y);
      setRoomInvite(code);
      (el("room-code") as HTMLInputElement).value = code;
      el("online").classList.add("hidden");
      resume();
    },
    players: (players) => {
      remoteRiders.update(players);
      sound.setRemotePlayers(players.filter(p=>!p.state.stored));
      el("online-members").textContent = network.active
        ? `${roomConnectedPlayers??'…'}/4 viajantes · Você${players.length ? " · " + players.map((p) => p.name + (p.connected ? "" : " (reconectando)")).join(" · ") : ""}`
        : "";
    },
    ended: () => {
      if(personal)training.cancel();
      if(onlinePosition){
        const solo=career.state.finance?.parking;
        foot.stored=impounded(career.state,settings.vehicle)||!!solo?.stored||!!solo?.list.some(v=>v.id===settings.vehicle);
        if(foot.stored&&foot.riding)foot.disembark(ride.x,ride.z-1.1,ride.heading,obstacles,ride.y);
        lastOnlinePosition=foot.snapshot(ride);
        onlinePosition=false;
      }
      roadEvents.clear();
      remoteRiders.clear();
      sound.setRemotePlayers([]);
      setRoomInvite('');
      el("connection-badge").textContent = "Solo";
    },
  });
  const showRecovery=reconnectDialog(network,()=>!!career.state.job,()=>{network.leave();resume()});
  const cloudMenu=mountCloudMenu(()=>accountChangeBlock(network,!!career.state.job),()=>{
    if(started)flushLocalProgress();
  },message=>{
    if(network.active||network.connecting)network.leave();
    notify(message);
  });
  const homeGarage=world.homes[0].garage;
  const motocross=mountMotocross(scene,career,network,{x:homeGarage.x+1.55,z:homeGarage.z-1.25},
    cloudMenu.motocrossTiming,pause,()=>{if(!document.hidden&&!network.recovery)resume()});
  network.assistAccount=!!currentOwner();
  network.assistToken=cloudMenu.assistToken;
  network.assistNotice=notify;
  network.assistReceipt=receiveAssistance;
  career.onFreightChange(prioritized=>{
    if(prioritized){
      const manual=gps.manual;
      gps.cancel();
      syncGps();
      if(manual)chart.clearDestination(manual);
    }
    network.syncCheckpoint();
  });
  window.addEventListener("pagehide",()=>{
    flushLocalProgress();
    void cloudMenu.saveNow();
  });
  const inviteCode = new URLSearchParams(location.search).get("room");
  if (inviteCode) {
    (el("room-code") as HTMLInputElement).value = inviteCode
      .toUpperCase()
      .slice(0, 8);
    el("online").classList.remove("hidden");
  }
  try {
    (el("nickname") as HTMLInputElement).value =
      localProgress().read().data.nickname ?? "";
  } catch {}
  function openOnline() {
    if (playing) pause();
    el("online").classList.remove("hidden");
  }
  el("online-open").onclick = openOnline;
  el("online-close").onclick = () => el("online").classList.add("hidden");
  let validatingRoom=false;
  for (const [id, type] of [
    ["room-create", "create"],
    ["room-join", "join"],
  ] as const)
    el(id).onclick = async () => {
      if (network.connecting || validatingRoom) return;
      const request=roomDetails(type);
      if(!request)return;
      const {name,code,choice}=request;
      try {
        localProgress().update(data=>{data.nickname=name});
      } catch {}
      void sound.start().catch(() => {});
      validatingRoom=true;
      try{
        const reason=await cloudMenu.roomAccess();
        if(el("online").classList.contains("hidden"))return;
        if(reason){el("online-status").textContent=reason;return}
        el("online-status").textContent="Preparando motos…";
        await prepareOnline();
        if(el("online").classList.contains("hidden"))return;
        network.connect(type,name,settings.vehicle,code,choice!=="off",isTrafficDensity(choice)?choice:defaultTrafficDensity);
      }finally{validatingRoom=false}
    };
  el("room-leave").onclick = () => {
    network.leave();
    el("online-status").textContent =
      "Você saiu da sala. O passeio solo continua.";
  };
  // Local-only, reproducible visual QA viewpoints, eliminated from production builds.
  if (import.meta.env.DEV) {
    const inspect = new URLSearchParams(location.search).get("inspect");
    if (inspect === "vaqueiros" || inspect === "ferrovia") {
      const track = interior.roads.find(t => t.id === (inspect === "vaqueiros" ? "ramal-vaqueiros" : "via-da-estacao"))!;
      const crossing = inspect === "vaqueiros" ? track.points.length - 1 : nearestRoute(railSpan.x, railSpan.z).index;
      const start = besideTrack(track, crossing - 18, -1.7);
      ride.x = start.x;
      ride.z = start.z;
      ride.heading = start.angle;
      ride.contact();
    }
    if (inspect === "motocross" || inspect === "salto") {
      const track = interior.roads.find(road => road.id === "motocross-ida")!;
      // A straight 120 m run-up to the crest, starting from rest.
      const start = besideTrack(track, inspect === "salto" ? 455 : 5, 0);
      const crest = track.points[483];
      ride.x = start.x;
      ride.z = start.z;
      ride.heading = inspect === "salto"
        ? Math.atan2(crest.x - start.x, crest.z - start.z)
        : start.angle;
      ride.contact();
    }
    if (inspect === "barragem") {
      ride.x = dam.x + 208;
      ride.z = dam.z + 110;
      ride.heading = Math.atan2(dam.x - ride.x, dam.z + 30 - ride.z);
      ride.contact();
    }
    if (inspect === "ponte-barragem") {
      const approach = besideTrack(reservoirBridge.track, reservoirBridge.first - 11, -2.45);
      ride.x = approach.x;
      ride.z = approach.z;
      ride.heading = approach.angle;
      ride.contact();
    }
    if (inspect === "sao-bento") {
      const plaza = interior.sites.find(site => site.feature === "square")!;
      ride.x = plaza.x - 38;
      ride.z = plaza.z;
      ride.heading = Math.PI / 2;
      ride.contact();
    }
    if (inspect === "concessionaria") {
      const site = world.dealers[0];
      ride.x = site.x;
      ride.z = site.z;
      ride.contact();
    }
    if (inspect === "fretes" || inspect === "oficina") {
      const site = (inspect === "fretes" ? world.depots : world.shops)[0];
      const station = stations[0];
      const road = nearestRoute(station.x, station.z);
      ride.x = site.x;
      ride.z = site.z;
      ride.heading = Math.atan2(station.x - road.x, station.z - road.z)
        + (inspect === "oficina" ? Math.PI / 2 : 0);
      ride.contact();
    }
    if (inspect === "casa") {
      const home=world.homes[0];
      ride.x=home.garage.x-4;
      ride.z=home.garage.z;
      ride.heading=Math.PI/2;
      ride.contact();
    }
    if (inspect === "lavagem") {
      const bay = world.washBays[0];
      ride.x = bay.x;
      ride.z = bay.z;
      ride.heading = bay.angle;
      ride.contact();
    }
    if (inspect === "posto") {
      ride.x = stations[0].x;
      ride.z = stations[0].z + 8;
      ride.heading = Math.PI;
      ride.contact();
    }
    if (inspect === "trafego") {
      const [start, next] = road;
      ride.x = start.x;
      ride.z = start.z;
      ride.heading = Math.atan2(next.x - start.x, next.z - start.z);
      ride.contact();
    }
    if (inspect === "mirante") {
      ride.x = LOOKOUT.x;
      ride.z = LOOKOUT.z + 7;
      ride.heading = Math.PI;
      ride.contact();
    }
    if (inspect === "ponte") {
      const b = bridges[0];
      ride.x = b.x - b.dx * 38;
      ride.z = b.z - b.dz * 38;
      ride.heading = Math.atan2(b.dx, b.dz);
      ride.contact();
    }
    if (inspect === "viaduto-brisa" || inspect === "viaduto-brisa-baixo") {
      const route=routes.find(t=>t.id===(inspect==="viaduto-brisa"?BRISA_VIADUCT:"main"))!;
      const index=inspect==="viaduto-brisa"?2:brisaPortoEntrance+47;
      const p=route.points[index],q=route.points[index+1];
      ride.x=p.x;ride.z=p.z;ride.y=p.y;
      ride.heading=Math.atan2(q.x-p.x,q.z-p.z);
      ride.contact();
    }
    // Keep the start button available for a playable suspension check.
    if (inspect === "terra" || inspect === "suspensao") {
      const t = routes.find((t) => t.id === "farm")!,
        index = inspect === "suspensao" ? 52 : 150,
        p = t.points[index],
        q = t.points[index + 1];
      ride.x = p.x;
      ride.z = p.z;
      ride.heading = Math.atan2(q.x - p.x, q.z - p.z);
      ride.contact();
    }
    if (inspect === "camping" || inspect === "cachoeira") {
      const p = specials.find(
        (p) => p.kind === (inspect === "camping" ? "camp" : "waterfall"),
      )!;
      ride.x = p.x;
      ride.z = p.z + 18;
      ride.heading = inspect === "camping" ? Math.PI : 2.45;
      ride.contact();
    }
    if (inspect === "centro") {
      const t = routes.find((t) => t.id === "north")!,
        p = t.points.at(-12)!,
        q = t.points.at(-11)!;
      ride.x = p.x;
      ride.z = p.z;
      ride.heading = Math.atan2(q.x - p.x, q.z - p.z);
      ride.contact();
    }
    if (
      [
        "posto",
        "mirante",
        "ponte",
        "terra",
        "centro",
        "camping",
        "cachoeira",
        "barragem",
      ].includes(inspect || "")
    ) {
      el("intro").classList.add("hidden");
      el("hud").classList.remove("hidden");
    }
  }
  const cruiseIndicator=document.createElement("small");
  cruiseIndicator.id="cruise-indicator";
  cruiseIndicator.className="cruise-indicator";
  cruiseIndicator.hidden=true;
  document.querySelector(".speed")?.append(cruiseIndicator);
  const syncCruiseIndicator=()=>{
    const indicator=document.getElementById("cruise-indicator") as HTMLElement;
    indicator.hidden=!cruise.active;
    indicator.textContent=cruise.active
      ? "◉ CRUZEIRO · "+Math.round(cruise.targetKmh)+" km/h"
      : "";
  };
  const currentVehicle=document.createElement("small");
  currentVehicle.id="vehicle-current";
  el("panel").querySelector(".sheet")?.prepend(currentVehicle);
  const previewOutfit=mountOutfitMenu(renderer,settings,()=>{
    dressLocalRider();
    save(settings);
  },()=>dressLocalRider(),()=>career.state.needs);
  const riderMenu = el("rider-pause") as HTMLSelectElement;
  riderMenu.value = settings.femaleRider ? "female" : "male";
  riderMenu.onchange = () => {
    settings.femaleRider = riderMenu.value === "female";
    if(!settings.femaleRider&&settings.parts.pants==='curto')settings.parts.pants='cria';
    bike.riderRig.setFemale(settings.femaleRider);
    dressLocalRider();
    previewOutfit();
    save(settings);
  };
  const helmetMenu = el("helmet-pause") as HTMLSelectElement;
  helmetMenu.value = helmetId(settings);
  helmetMenu.onchange = () => {
    selectHelmet(settings,helmetMenu.value);
    dressLocalRider();
    bike.riderRig.setFullFace(settings.fullFace,settings.trailHelmet,settings.jetHelmet,settings.stormHelmet);
    previewOutfit();
    save(settings);
  };
  function refreshCareer() {
    if(personal)return;
    const current = getVehicle(settings.vehicle);
    el("vehicle-current").textContent = "Moto atual · " + current.name;
    const g = equipment(career.state, settings.vehicle);
    bike.cargo.visible = !bike.pickup&&g.box;
    bike.applyStyle(g);
    ride.equipment = g;
    if (g.color) bikeColors[settings.vehicle] = g.color;
    applyBikeColor(bike, bikeColors[settings.vehicle]);
  }
  window.addEventListener("storage", refreshCareer);
  refreshCareer();
  async function checkExplorationReward() {
    if (career.state.cubUnlocked || !exploration.allPlacesDiscovered)
      return;
    let awarded = false;
    try {
      await career.change((s) => {
        awarded = awardCub(s);
      });
      refreshCareer();
      if (awarded) notify("Mapa completo · Honda Cub na garagem!");
    } catch {
      notify("Falha ao salvar a recompensa de exploração");
    }
  }
  void checkExplorationReward();
  let lastSplash=-Infinity;
  let inspectHour: number | undefined;
  let inspectWeather: WeatherPreview | undefined;
  // Reproducible local-only inspection views for models, rider and new regions.
  if (import.meta.env.DEV) {
    const q = new URLSearchParams(location.search),
      view = q.get("inspect");
    const preview = q.get("weather");
    if (preview==="clear"||preview==="storm"||preview==="rain"||preview==="fog"||preview==="drying")
      inspectWeather=preview;
    if (q.has("hour")) {
      const hour = Number(q.get("hour"));
      if (Number.isFinite(hour)) inspectHour = ((hour % 24) + 24) % 24;
    }
    const surveyViews: Record<string, [number, number]> = {
      postoPoente: [0, 0.176],
      trevo: [0, 0.385],
      panorama: [0, 0.758],
      paredao: [1, 0.205],
      cotovelos: [1, 0.44],
      vale: [1, 0.69],
      milharal: [2, 0.345],
      capela: [3, 0.314],
      travessia: [2, -1],
    };
    if (view && surveyViews[view]) {
      const [section, f] = surveyViews[view],
        r = horizons.roads[section];
      Object.assign(window, {
        horizonStats: () => ({
          calls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          geometries: renderer.info.memory.geometries,
          chunks: world.chunkCount,
          colliders: obstacles.length,
        }),
      });
      const idx =
        f < 0
          ? Math.max(0, r.points.findIndex((p) => p.x >= horizons.creek.x) - 9)
          : Math.floor(f * (r.points.length - 1));
      let sample = idx,
        offset = 0;
      Object.assign(window, {
        advanceSurvey: (meters: number, kmh: number) => {
          offset += meters;
          while (
            sample + 2 < r.points.length &&
            offset >= r.points[sample].distanceTo(r.points[sample + 1])
          ) {
            offset -= r.points[sample].distanceTo(r.points[sample + 1]);
            sample++;
          }
          const a = r.points[sample],
            b = r.points[sample + 1],
            t = Math.min(1, offset / a.distanceTo(b));
          ride.x = a.x + (b.x - a.x) * t;
          ride.z = a.z + (b.z - a.z) * t;
          ride.heading = Math.atan2(b.x - a.x, b.z - a.z);
          ride.speed = kmh / 3.6;
          ride.contact();
        },
      });
      const p = r.points[idx],
        q = r.points[idx + 1];
      ride.x = p.x;
      ride.z = p.z;
      ride.heading = Math.atan2(q.x - p.x, q.z - p.z);
      ride.contact();
      camera.orbit =
        view === "milharal"
          ? 0.42
          : view === "capela"
            ? 0.22
            : view === "cotovelos"
              ? 0.85
              : 0;
      camera.pitch = -0.43;
      camera.initialized = false;
      el("intro").classList.add("hidden");
      el("hud").classList.remove("hidden");
    }
    if (view === "wheelie" || view === "tuck") {
      ride.bodyLean = view === "wheelie" ? -1 : 1;
      ride.wheelie = view === "wheelie" ? Math.PI / 4 : 0;
      ride.speed = 10;
      camera.orbit = 1.1;
    }
    if (view === "coast") {
      ride.x = 6090;
      ride.z = -250;
      ride.heading = Math.PI / 2;
      ride.contact();
    }
    if (view === "dry") {
      ride.x = 3800;
      ride.z = -2200;
      ride.heading = 0.5;
      ride.contact();
    }
    if (
      view === "model" ||
      view === "first" ||
      view === "firstdown" ||
      view === "lean"
    ) {
      camera.orbit = view === "first" || view === "firstdown" ? 0 : 1.1;
      if (view === "first" || view === "firstdown") {
        camera.toggle();
        camera.pitch = view === "firstdown" ? -1.0 : 0;
      }
      if (view === "lean") {
        ride.speed = 12;
        ride.steer = 0.7;
      }
    }
    if (
      [
        "coast",
        "dry",
        "model",
        "first",
        "firstdown",
        "lean",
        "wheelie",
        "tuck",
      ].includes(view || "")
    ) {
      el("intro").classList.add("hidden");
      el("hud").classList.remove("hidden");
    }
  }
  const soloMode=()=>!network.active&&!network.connecting;
  const canRestAlone=()=>soloMode()||network.connected&&roomConnectedPlayers===1;
  function homePresence(){
    if(!network.active)return;
    const homeKeys=(career.state.homes??[]).reduce((keys,index)=>keys|(1<<index),1);
    const host=world.homes.find(h=>h.doorsOpen&&ownsHome(career.state,h.index)&&
      !career.state.finance?.leases[h.index]&&h.inside(person()));
    return {homeKeys,openHome:host?.index};
  }
  const visiting=(index:number)=>network.connected&&!ownsHome(career.state,index)&&
    network.parking.some(p=>p.owner!==network.session?.id&&p.openHome===index);
  function updateHomeAccess(){
    if(!network.connecting&&!network.passengerOf){
      for(const home of world.homes){
        if((!network.active&&!home.visiting)||ownsHome(career.state,home.index)||visiting(home.index))continue;
        const inside=onProperty(home.index,person());
        const moveBike=!foot.stored&&onProperty(home.index,ride);
        if(!inside&&!moveBike)continue;
        if(moveBike){
          crashView.reset();fallEventHandled=false;
          ride.x=home.garage.x;ride.z=home.garage.z;ride.y=ground(ride.x,ride.z);
          ride.heading=home.angle;ride.liftHere();ride.engine.stop();
        }
        if(inside&&!foot.riding)foot.disembark(home.entry.x,home.entry.z,home.angle,nearbyObstacles(),home.y);
        if(inside){
          roadLife.endVisit();
          camera.initialized=false;
          notify('Casa fechada · você voltou para a entrada.');
        }
      }
    }
    world.setHomeAccess(index=>ownsHome(career.state,index),visiting);
  }
  function housing(){
    if(foot.mode!=='WALKING'||network.passengerOf||crashView.active)return;
    for(const home of world.homes){
      if(!ownsHome(career.state,home.index)&&!visiting(home.index)){
        if(home.atEntrance(foot))return {home,mode:'Casa à venda' as const};
      }else if(career.state.finance?.leases[home.index])continue;
      else if(home.byBed(foot))return {home,mode:'Descansar' as const};
      else if(home.inside(foot)&&!home.inGarage(foot))return {home,mode:'Casa' as const};
    }
    const home=currentGarage();
    if(home)return {home,mode:'Garagem' as const};
  }
  function currentGarage(){
    if(foot.mode!=='WALKING'||network.passengerOf||ride.fallen||crashView.active)return;
    return world.homes.find(home=>(ownsHome(career.state,home.index)||visiting(home.index))&&home.inGarage(foot));
  }
  function chooseVehicle(id: VehicleId): boolean {
    if(friendBike||lentHere)return false;
    if(impounded(career.state,id)||lent(career.state,id))return false;
    if(personal)training.cancel();
    deactivateCruise();
    if (career.state.job && career.state.job.vehicle !== id) {
      notify("Conclua o trabalho antes de trocar de moto");
      return false;
    }
    if (
      !career.state.owned.includes(id) &&
      !(
        import.meta.env.DEV &&
        new URLSearchParams(location.search).has("inspect")
      )
    ) {
      return false;
    }
    aeroPosture.cancel();
    rearBrakeTuckContext = false;
    if (started){finishPlugTrip(settings.vehicle);saveWear(settings.vehicle)}
    crashView.reset();
    scene.remove(bike.root);
    const clothingDirt=bike.riderRig.clothingDirt.value;
    disposeBike(bike);
    settings.vehicle = id;
    setBeam(false);
    ignition=new Ignition();
    bike = createBike(id,registration(id));
    bike.dirt.value = dirtLevels[id];
    bike.riderRig.clothingDirt.value=clothingDirt;
    bike.pet.setUnlocked(career.state.pet && caramelosMission.petUnlocked);
    bike.riderRig.setFemale(settings.femaleRider);
    bike.riderRig.setFullFace(settings.fullFace,settings.trailHelmet,settings.jetHelmet,settings.stormHelmet);
    dressLocalRider();
    assignLocalBikeLayer(bike.root);
    applyBikeColor(bike, bikeColors[settings.vehicle]);
    enableShadows(bike.root,.2);
    scene.add(bike.root);
    ride.spec = getVehicle(id);
    ride.engine.stop();
    sound.setStarting(false);
    ride.speed = 0;
    ride.fallen = false;
    ride.crash = undefined;
    fallEventHandled = false;
    ride.engine.reset(ride.spec.idleRpm);
    ride.lean = 0;
    ride.resetBody();
    ride.contact();
    sound.vehicle = id;
    updateTransmissionUi();
    camera.initialized = false;
    el("vehicle-current").textContent =
      "Veículo atual · " + ride.spec.name;
    refreshCareer();
    save(settings);
    return true;
  }
  let padHorn = false,
    hornHeld = false;
  function updateHorn() {
    const held =
      playing &&
      foot.riding &&
      (keys.has("KeyH") || touchInputs.horn || padHorn);
    if (held === hornHeld) return;
    hornHeld = held;
    sound.setHorn(held);
    network.horn(held);
  }
  function toggleCamera() {
    camera.toggle();
    (el("camera-mode") as HTMLSelectElement).value = camera.firstPerson
      ? "first"
      : "third";
    el("camera-first-options").hidden = !camera.firstPerson;
    el("camera-third-options").hidden = camera.firstPerson;
  }
  function deactivateCruise() {
    if (cruise.active) cruise.deactivate();
    const button = touchControls.querySelector<HTMLButtonElement>(
      '[data-touch-action="cruise"]',
    );
    button?.classList.remove("active");
    syncCruiseIndicator();
  }
  function toggleCruise(manualHeld=false) {
    if (!playing || !foot.riding || ride.fallen || ride.gear<=0 ||
      !ride.engine.running || ride.fuel.get(ride.spec.id)<=0) {
      notify("Controle de cruzeiro indisponível");
      return;
    }
    if (cruise.active) {
      deactivateCruise();
      notify("Controle de cruzeiro desativado");
      return;
    }
    if (!cruise.activate(Math.abs(ride.speed)*3.6,manualHeld)) {
      notify("Cruzeiro requer velocidade mínima de 20 km/h");
      return;
    }
    const button = touchControls.querySelector<HTMLButtonElement>(
      '[data-touch-action="cruise"]',
    );
    button?.classList.add("active");
    syncCruiseIndicator();
    notify("Controle de cruzeiro · "+Math.round(cruise.targetKmh)+" km/h");
  }
  el("camera-mode").onchange = () => {
    if (
      ((el("camera-mode") as HTMLSelectElement).value === "first") !==
      camera.firstPerson
    )
      toggleCamera();
  };
  const cameraNumber = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
  const bikeCameraPreferences = loadBikeCameraPreferences();
  let cameraBikeId = ride.spec.id;
  const isFirstPersonControl = (name: string): name is FirstPersonControl =>
    (firstPersonControls as readonly string[]).includes(name);
  const cameraSettingValue = (name: (typeof cameraControlNames)[number]) =>
    isFirstPersonControl(name)
      ? bikeCameraPreferences[cameraBikeId]?.[name] ?? settings[name]
      : settings[name];
  const applyCameraPreferences = () => {
    const merged = { ...settings };
    for (const name of firstPersonControls)
      merged[name] = cameraSettingValue(name);
    camera.setPreferences(merged);
  };
  const cameraSliders = cameraControlNames.map((name) => {
    const slider = el(name) as HTMLInputElement;
    const output = el(name + "-value");
    const render = () => {
      const value = cameraSettingValue(name);
      slider.value = String(value);
      output.textContent = (cameraControls[name].initial === 0 && value > 0 ? "+" : "")
        + cameraNumber.format(value) + cameraControls[name].unit;
    };
    slider.oninput = () => {
      const value = cameraValue(name, slider.valueAsNumber);
      if (isFirstPersonControl(name)) {
        bikeCameraPreferences[cameraBikeId] = {
          ...bikeCameraPreferences[cameraBikeId],
          [name]: value,
        };
        saveBikeCameraPreferences(bikeCameraPreferences);
      } else {
        settings[name] = value;
        save(settings);
      }
      render();
      applyCameraPreferences();
    };
    render();
    return { name, render };
  });
  const refreshBikeCamera = () => {
    if (ride.spec.id === cameraBikeId) return;
    cameraBikeId = ride.spec.id;
    for (const { render } of cameraSliders) render();
    applyCameraPreferences();
  };
  applyCameraPreferences();
  if(firstPerson&&!camera.firstPerson)toggleCamera();
  el("camera-reset").onclick = () => {
    delete bikeCameraPreferences[cameraBikeId];
    saveBikeCameraPreferences(bikeCameraPreferences);
    for (const { name, render } of cameraSliders) {
      if (!isFirstPersonControl(name))
        settings[name] = cameraControls[name].initial;
      render();
    }
    applyCameraPreferences();
    save(settings);
  }; 
  const bikeMirrors = el("bike-mirrors-enabled") as HTMLInputElement;
  bikeMirrors.checked = settings.bikeMirrors;
  bikeMirrors.onchange = () => {
    settings.bikeMirrors = bikeMirrors.checked;
    save(settings);
  };
  const mirrorEnabled = el("rear-mirror-enabled") as HTMLInputElement;
  mirrorEnabled.checked = settings.rearMirror;
  mirrorEnabled.onchange = () => {
    settings.rearMirror = mirrorEnabled.checked;
    rearMirror.setEnabled(settings.rearMirror);
    save(settings);
  };
  const mirrorFps = el("rear-mirror-fps") as HTMLSelectElement;
  mirrorFps.value = String(settings.rearMirrorFps);
  mirrorFps.onchange = () => {
    settings.rearMirrorFps = Number(
      mirrorFps.value,
    ) as typeof settings.rearMirrorFps;
    rearMirror.setConfiguration({ fps: settings.rearMirrorFps });
    save(settings);
  };
  const mirrorResolution = el("rear-mirror-resolution") as HTMLSelectElement;
  mirrorResolution.value = String(settings.rearMirrorWidth);
  mirrorResolution.onchange = () => {
    settings.rearMirrorWidth = Number(
      mirrorResolution.value,
    ) as typeof settings.rearMirrorWidth;
    rearMirror.setConfiguration({ width: settings.rearMirrorWidth });
    save(settings);
  };
  for (const name of ["deadzone", "sensitivity"] as const) {
    (el(name) as HTMLInputElement).value = String(settings[name]);
    el(name).oninput = () => {
      settings[name] = Number((el(name) as HTMLInputElement).value);
      save(settings);
    };
  }
  const transmission = el("transmission") as HTMLSelectElement,
    transmissionControls = el("transmission-controls");
  transmission.value = settings.transmission;
  function pushGears(){
    return !personal&&!ride.engine.running&&!ride.fallen&&!network.passengerOf&&
      Number.isFinite(bumpSpeed(ride.spec.id))&&(foot.mode==='PUSHING'||foot.mode==='WALKING'&&foot.near(ride));
  }
  function canShift(){return playing&&(foot.riding&&settings.transmission==='manual'||pushGears())}
  function updateTransmissionUi() {
    const manual = settings.transmission === "manual";
    el("touch-shifts").classList.toggle("hidden", !manual);
    if(ride.spec.id==='saveiro'){
      transmissionControls.textContent=manual
        ? 'Com o carro parado, use PageDown ou ↓ para reduzir de 1ª para N e R. PageUp ou ↑ para voltar.'
        : 'Segure Q, B no controle ou Ré na tela para dar ré. Solte para parar.';
      return;
    }
    transmissionControls.textContent = manual
      ? "Manual: PageUp/PageDown ou direcional ↑/↓ no controle. Parado em 1ª, reduza para N."
      : "Automático: ao empurrar para pegar no tranco, segure a embreagem para engatar a 2ª.";
  }
  transmission.onchange = () => {
    settings.transmission = transmission.value as typeof settings.transmission;
    updateTransmissionUi();
    save(settings);
  };
  updateTransmissionUi();
  ride.sandAt = (x, z) => roadEvents.sandAt(x, z);
  const postureKey = el("posture-key") as HTMLSelectElement,
    postureButton = el("posture-button") as HTMLSelectElement;
  postureKey.value = settings.postureKey;
  postureButton.value = String(settings.postureButton);
  const updateCommandLabels = () => {
    el("command-posture-key").textContent = postureKey.selectedOptions[0].textContent;
    el("command-posture-button").textContent = postureButton.selectedOptions[0].textContent;
    el("command-starter-button").textContent = settings.postureButton === 8 ? "L3" : "Voltar / View";
    el("command-drift-button").textContent = settings.postureButton === 11 ? "L3" : "R3";
  };
  updateCommandLabels();
  postureKey.onchange = () => {
    settings.postureKey = postureKey.value;
    updateCommandLabels();
    save(settings);
  };
  postureButton.onchange = () => {
    settings.postureButton = Number(postureButton.value);
    updateCommandLabels();
    save(settings);
  };
  function togglePosture() {
    if (
      playing &&
      foot.riding &&
      !ride.fallen
    ) {
      if (ride.posture.toggleStanding(ride.speed)) aeroPosture.cancel();
    }
  }
  // Optional rig anchors for checking grip, peg, seat and pelvis alignment in development.
  const rigMarkers =
    import.meta.env.DEV &&
    new URLSearchParams(location.search).has("debug-rider")
      ? Array.from({ length: 6 }, (_, i) => {
          const marker = new T.Mesh(
            new T.SphereGeometry(0.025, 8, 6),
            new T.MeshBasicMaterial({
              color:
                i < 2
                  ? 0xffca32
                  : i < 4
                    ? 0x33d3ff
                    : i === 4
                      ? 0xff5588
                      : 0x74f590,
              depthTest: false,
            }),
          );
          marker.renderOrder = 10;
          scene.add(marker);
          return marker;
        })
      : undefined;
  const handlingDebug =
    import.meta.env.DEV &&
    new URLSearchParams(location.search).get("debug-handling") === "1";
  const combinedBrakes = el("combined-brakes") as HTMLInputElement;
  combinedBrakes.checked = settings.combinedBrakes;
  combinedBrakes.onchange = () => {
    settings.combinedBrakes = combinedBrakes.checked;
    save(settings);
  };
  const autoBlip = el("auto-blip") as HTMLInputElement;
  autoBlip.checked = settings.autoBlip;
  ride.engine.autoBlip = settings.autoBlip;
  autoBlip.onchange = () => {
    settings.autoBlip = autoBlip.checked;
    ride.engine.autoBlip = settings.autoBlip;
    save(settings);
  };
  const autoTuck = el("auto-tuck") as HTMLInputElement;
  autoTuck.checked = settings.autoTuck;
  autoTuck.onchange = () => {
    settings.autoTuck = autoTuck.checked;
    save(settings);
  };
  const aeroPostureMode = el("aero-posture-mode") as HTMLSelectElement;
  aeroPostureMode.value = settings.aeroPostureMode;
  aeroPostureMode.onchange = () => {
    settings.aeroPostureMode =
      aeroPostureMode.value === "toggle" ? "toggle" : "hold";
    aeroPosture.cancel();
    save(settings);
  };
  const groundRoute = el("ground-route") as HTMLInputElement;
  groundRoute.checked = settings.groundRoute;
  groundRoute.onchange = () => {
    settings.groundRoute = groundRoute.checked;
    save(settings);
    syncGps();
  };
  const carameloMapMode = el("caramelo-map-mode") as HTMLSelectElement,
    carameloDiscoveryRadius = el(
      "caramelo-discovery-radius",
    ) as HTMLSelectElement;
  carameloMapMode.value = settings.carameloMapMode;
  carameloMapMode.onchange = () => {
    settings.carameloMapMode =
      carameloMapMode.value as typeof settings.carameloMapMode;
    save(settings);
  };
  carameloDiscoveryRadius.value = String(settings.carameloDiscoveryRadius);
  carameloDiscoveryRadius.onchange = () => {
    settings.carameloDiscoveryRadius = Number(
      carameloDiscoveryRadius.value,
    ) as typeof settings.carameloDiscoveryRadius;
    save(settings);
  };
  function collectNearbyCaramelo() {
    if (!playing || !nearbyCaramelo) return;
    const found = caramelosMission.collect(nearbyCaramelo);
    if (!found) return;
    const dog = worldCaramelos.get(found.id);
    dog?.pet.react();
    if (dog) setTimeout(() => dog.pet.setUnlocked(false), 800);
    nearbyCaramelo = undefined;
    missionInteraction.classList.add("hidden");
    const touchCollect = touchControls.querySelector<HTMLButtonElement>(
      '[data-touch-action="collect"]',
    );
    touchCollect?.classList.add("hidden");
    updateMissionHud();
    if (caramelosMission.petUnlocked) {
      bike.pet.setUnlocked(true);
      sound.playDiscovery();
      notify(
        `Missão concluída · ${caramelosMission.foundCount}/${caramelosMission.total}. Seu pet agora vai com você!`,
      );
    } else {
      sound.playDiscovery();
      notify(
        `Caramelo encontrado · ${caramelosMission.foundCount}/${caramelosMission.total}`,
      );
    }
  }
  missionInteraction.onclick = collectNearbyCaramelo;
  for (const button of Array.from(
    touchControls.querySelectorAll<HTMLButtonElement>("[data-touch]"),
  )) {
    const control = button.dataset.touch as keyof typeof touchInputs;
    const release = (event:PointerEvent) => {
      if(control==="starter"&&event.type==="pointercancel")ignition.cancel(false);
      touchInputs[control] = false;
      if (control === "horn") updateHorn();
      button.classList.remove("pressed");
    };
    button.addEventListener("pointerdown", (event: PointerEvent) => {
      event.preventDefault();
      event.stopPropagation();
      touchInputs[control] = true;
      if(control==="starter"&&playing)ignition.begin();
      if (control === "horn") updateHorn();
      button.classList.add("pressed");
      button.setPointerCapture(event.pointerId);
    });
    for (const name of [
      "pointerup",
      "pointercancel",
      "lostpointercapture",
    ] as const)
      button.addEventListener(name, release);
  }
  beamButton.setAttribute("aria-label", "Farol. Toque para alternar alto e baixo. Segure para ligar ou desligar.");
  beamButton.onpointerdown = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!event.isPrimary) return;
    beamButton.setPointerCapture(event.pointerId);
    startBeamPress("touch");
  };
  beamButton.onpointerup = (event) => {
    if (event.isPrimary) releaseBeamPress("touch");
  };
  beamButton.onlostpointercapture = () => {
    if (beamPress === "touch") cancelBeamPress();
  };
  for (const button of Array.from(
    touchControls.querySelectorAll<HTMLButtonElement>('[data-touch-action]:not([data-touch-action="beam"])'),
  ))
    button.addEventListener("pointerdown", (event: PointerEvent) => {
      event.preventDefault();
      event.stopPropagation();
      switch (button.dataset.touchAction) {
        case "camera":
          if (playing) toggleCamera();
          break;
        case "cruise":
          toggleCruise(touchInputs.throttle);
          break;
        case "shift-up":
          if (canShift()) {
            deactivateCruise();
            ride.engine.requestShift(
              1,
              ride.speed,
              ride.spec,
              ride.topSpeed,
            );
          }
          break;
        case "shift-down":
          if (canShift()) {
            deactivateCruise();
            ride.engine.requestShift(
              -1,
              ride.speed,
              ride.spec,
              ride.topSpeed,
            );
          }
          break;
        case "collect":
          collectNearbyCaramelo();
          break;
      }
    });
  const rideEffects=new RideEffects();
  const bloom=el('bloom') as HTMLInputElement;
  bloom.checked=rideEffects.bloom=settings.bloom;
  bloom.onchange=()=>{
    settings.bloom=rideEffects.bloom=bloom.checked;
    if(!bloom.checked)rideEffects.release();
    save(settings);
  };
  const occlusion=el('ambient-occlusion') as HTMLInputElement;
  occlusion.checked=rideEffects.ambientOcclusion=settings.ambientOcclusion;
  occlusion.onchange=()=>{
    settings.ambientOcclusion=rideEffects.ambientOcclusion=occlusion.checked;
    if(!occlusion.checked)rideEffects.release();
    save(settings);
  };
  const adaptiveResolution=new AdaptiveResolution();
  function quality() {
    const q = settings.quality;
    const preset=qualityPresets[q==='personalizado'?'medio':q];
    traffic.setQuality(q);
    adaptiveResolution.reset();
    sizeCanvas();
    configureShadows(renderer, sun, preset.shadow);
    rearMirror.setViewDistance(preset.viewDistance);
    camera.camera.far = preset.viewDistance;
    camera.camera.updateProjectionMatrix();
    (scene.fog as T.Fog).far = Math.min(700,preset.viewDistance-50);
    save(settings);
  }
  quality();
  (el("quality") as HTMLSelectElement).value = settings.quality;
  const motionBlur=el('motion-blur') as HTMLInputElement;
  motionBlur.checked=settings.motionBlur;
  motionBlur.onchange=()=>{
    settings.motionBlur=motionBlur.checked;
    save(settings);
  };
  (el("adaptive-quality") as HTMLInputElement).checked=settings.adaptiveQuality;
  el("adaptive-quality").onchange=e=>{settings.adaptiveQuality=(e.target as HTMLInputElement).checked;adaptiveResolution.reset();save(settings)};
  (el("target-fps") as HTMLSelectElement).value=String(settings.targetFps);
  el("target-fps").onchange=e=>{settings.targetFps=Number((e.target as HTMLSelectElement).value) as 30|60;save(settings)};
  (el("custom-pixel-ratio") as HTMLInputElement).value=String(settings.customPixelRatio);
  el("custom-pixel-ratio").oninput=e=>{settings.customPixelRatio=Number((e.target as HTMLInputElement).value);settings.quality='personalizado';(el('quality') as HTMLSelectElement).value=settings.quality;quality()};
  bindAudioSettings(settings,()=>save(settings),sound);
  el("quality").onchange = (e) => {
    settings.quality = (e.target as HTMLSelectElement)
      .value as typeof settings.quality;
    if(settings.quality!=='personalizado'){
      const preset=qualityPresets[settings.quality];
      rearMirror.setConfiguration({width:preset.mirrorWidth,fps:preset.mirrorFps});
      settings.rearMirrorWidth=preset.mirrorWidth;settings.rearMirrorFps=preset.mirrorFps;
      (el('rear-mirror-fps') as HTMLSelectElement).value=String(preset.mirrorFps);
      (el('rear-mirror-resolution') as HTMLSelectElement).value=String(preset.mirrorWidth);
    }
    quality();
  };
  let pausedSpeed=0;
  function pause() {
    // Online with company the world never stops: only pause while stopped.
    // Solo (or alone in the room) pause anytime and resume at the same speed.
    const withCompany=network.active&&(roomConnectedPlayers===undefined||roomConnectedPlayers>=2);
    if(withCompany&&Math.abs(ride.speed)>.5){notify('No online, pare a moto para pausar.');return}
    pausedSpeed=withCompany||ride.fallen||!foot.riding?0:ride.speed;
    cancelPhysicalAssistance();
    eyes.hide();
    flushNeeds();
    sound.updateWeather();sound.grill(0);
    sound.update(0,ride.gear,0,true);
    aeroPosture.cancel();
    rearBrakeTuckContext = false;
    deactivateCruise();
    ignition.cancel();ride.engine.cancelStarter();
    sound.setStarting(false);
    saveTravel();
    if (!ride.fallen) ride.resetBody();
    ride.brakeInput = 0;
    void ride.fuel.save().catch(() => notify("Falha ao salvar combustível"));
    saveDirt(dirtLevels,bike.riderRig.clothingDirt.value);
    // Finalize pending mileage before quoting a service or reading the notebook.
    if(currentOwner())saveWear(settings.vehicle);
    else try{saveWear(settings.vehicle,true)}catch{notify("Falha ao salvar quilometragem e desgaste")}
    washing = false;
    washPass.reset();
    playing = false;
    padHorn = false;
    updateHorn();
    rearMirror.setActive(false);
    ride.speed = 0;
    keys.clear();
    clearTouchInputs();
    touchControls.classList.remove("active");
    network.send(
      {
        crash: crashPose(),
        ...homePresence(),
        walker: walkerPose(),
        headlightOn,
        highBeam: headlightOn && highBeam,
        pose: networkPose(),
        frontCompression: ride.suspension.front.travel,
        rearCompression: ride.suspension.rear.travel,
        frontWheelSpeed: ride.frontWheelSpeed,
        rearWheelSpeed: ride.rearWheelSpeed,
        airborne: ride.airborne,
        verticalVelocity: ride.verticalVelocity,
        landingImpact: ride.landingImpact,
        dirt: bike.dirt.value,
        clothingDirt: bike.riderRig.clothingDirt.value,
        finish: ride.equipment.finish,
        rimColor: ride.equipment.rimColor,
        boxColor: ride.equipment.boxColor,
        mirrors: ride.equipment.mirrors,
        kit: ride.equipment.kit,
        registration: bike.licensePlate?.code,
        femaleRider: settings.femaleRider,
        skinTone: settings.skinTone,
        parts: settings.parts,
        riderColors: activeColors(settings),
        fullFace: settings.fullFace,
        trailHelmet: settings.trailHelmet,
        jetHelmet: settings.jetHelmet,
        stormHelmet: settings.stormHelmet,
        schoolBike:personal&&!friendBike?true:undefined,
        vehicleId: ride.spec.id,
        color: friendBike?friendBike.color:personal?schoolYellow:bikeColors[settings.vehicle],
        bodyLean: ride.bodyLean,
        wheelie: ride.wheelie,
        fallen: ride.fallen,
        braking: false,
        drifting: false,
        cargo: bike.cargo.visible,
        petUnlocked: career.state.job?.profession!=='taxi' && career.state.pet && caramelosMission.petUnlocked,
        revMatchSequence: ride.engine.revMatchSequence,
        rpm: onlineRpm(),
        x: ride.x,
        y: ride.visualY,
        z: ride.z,
        heading: ride.heading,
        speed: 0,
        pitch: ride.visualPitch,
        lean: ride.visualLean,
        steer: ride.steer,
        barAngle: ride.handlebarAngle,
      },
      performance.now(),
      true,
    );
    el("panel").classList.remove("hidden");
  }
  function resume() {
    if (network.recovery || fuelDialog.open) return;
    started = true;
    playing = true;
    if(pausedSpeed){ride.speed=pausedSpeed;pausedSpeed=0}
    rearMirror.setActive(true);
    el("intro").classList.add("hidden");
    el("panel").classList.add("hidden");
    el("hud").classList.remove("hidden");
    touchControls.classList.add("active");
    void sound
      .start()
      .then(() => {
        el("audio-status").textContent = "Áudio pronto";
      })
      .catch(() => {
        el("audio-status").textContent =
          "Falha ao carregar áudio. Recarregue para tentar novamente.";
        notify("Não foi possível carregar o áudio.");
      });
    last = performance.now();
    accumulator = 0;
  }
  // Gameplay callbacks can report results without opening a HUD notification.
  function notify(_text: string) {}

  const soloChoices=["intro-traffic","solo-traffic"].map(id=>el(id) as HTMLSelectElement);
  for(const select of soloChoices){
    select.value=soloTrafficEnabled?settings.soloTrafficDensity:"off";
    select.onchange=()=>{
      const choice=select.value;
      settings.soloTraffic=soloTrafficEnabled=isTrafficDensity(choice);
      if(isTrafficDensity(choice))settings.soloTrafficDensity=choice;
      for(const other of soloChoices)other.value=choice;
      save(settings);
      if(!network.active)clearTraffic();
    };
  }
  el("start").onclick = () => {
    const cancelingFreight = network.active && !!career.state.job;
    if(network.active || network.connecting)network.leave();
    resume();
    if(schoolResult){notify(schoolResult);schoolResult=null}
    else if (!ride.engine.running && !cancelingFreight)
      notify("Toque em B ou no botão de partida para colocar a chave. Segure para ligar.");
  };
  el("resume").onclick = resume;
  el("pause").onclick = pause;
  el("settings-open").onclick = pause;
  el("helmet-open").onclick = () => {
    pause();
    el("settings-tab-other").click();
    riderMenu.focus();
  };
  const towDialog=document.createElement('dialog');
  towDialog.className='career-dialog';
  towDialog.setAttribute('aria-label','Chamar guincho');
  document.body.append(towDialog);
  function transportUnavailable(){
    if(friendBike||lentHere)return 'Aguarde a devolução da moto.';
    if(assistanceLocked())return 'Desconecte os cabos da chupeta primeiro.';
    if(personal)return 'Encerre a atividade na autoescola primeiro.';
    if(!started)return 'Inicie o passeio primeiro.';
    if(garageBusy||network.connecting||network.recovery||network.active&&!network.connected)
      return 'Aguarde a sincronização da moto.';
    if(foot.stored)return 'Retire uma moto da garagem primeiro.';
    if(network.passengerOf||network.hasPassenger)return 'Desocupe a garupa primeiro.';
    if(!foot.riding&&Math.hypot(foot.x-ride.x,foot.z-ride.z)>8)return 'Aproxime-se da sua moto.';
  }
  function transportObstacles(){
    const hits=nearbyObstacles();
    for(const player of fleetPlayers())for(const v of player.list)hits.push({...v,r:1.2});
    return hits;
  }
  function transportTo(dest:ReturnType<typeof towArrival>,charge:Parameters<typeof career.changeNow>[0]){
    const travel=validateSoloPosition({...foot.snapshot(ride),...dest,bx:dest.x,by:dest.y,bz:dest.z,
      bh:dest.heading,walking:false,engineRunning:false});
    if(!travel)throw Error('Destino indisponível.');
    career.changeNow(charge,undefined,soloMode()?travel:undefined);
    deactivateCruise();
    crashView.reset();fallEventHandled=false;foot.reset();
    Object.assign(ride,dest);
    ride.liftHere();ride.engine.stop();headlightOn=false;setBeam(false);
    camera.initialized=false;mapHeading=NaN;
  }
  function showTow(){
    const id=settings.vehicle;
    const rescue=()=>({speed:ride.speed,ignition:ride.engine.ignition,
      failedBump:failedBump===id,fuel:ride.fuel.get(id)});
    openTow(towDialog,career.state,id,ride,transportUnavailable(),(where,quote)=>{
      const reason=transportUnavailable();
      if(reason)throw Error(reason);
      if(id!==settings.vehicle||playing)throw Error('Abra o guincho novamente.');
      const dest=towArrival(quote.station,where,transportObstacles());
      transportTo(dest,s=>{
        const blocked=towBlock(s,id);
        if(blocked)throw Error(blocked);
        const current=towOffer(s,id,ride,rescue());
        if(current.station!==quote.station||current.price!==quote.price)
          throw Error('Orçamento alterado. Consulte novamente.');
        if(current.emergency){
          if(where!=='shop')throw Error('Resgate disponível apenas para a oficina mais próxima.');
        }else chargeTransport(s,{key:crypto.randomUUID(),amount:quote.price});
      });
      failedBump=undefined;
      towDialog.close();
      if(phone.dialog.open)phone.dialog.close();else resume();
      syncGps();
      notify('Guincho · −'+cash(quote.price)+' · '+(where==='pump'?'Desça com V para abastecer':'Abra a oficina com F / A / ✕'));
    },rescue());
  }
  el("recover").onclick = () => {
    if(friendBike){network.returnLoan();resume();return}
    if(personal){training.cancel();resume();return}
    if(foot.stored||garageBusy){notify("Retire uma moto na garagem.");return}
    if (network.passengerOf) {
      notify("Desça da garupa para reposicionar sua moto.");
      return;
    }
    deactivateCruise();
    crashView.reset();
    foot.reset();
    ride.recover();
    camera.initialized = false;
    resume();
  };
  el("home").onclick = () => {
    training.cancel();
    stop.reset();traffic.responding=undefined;police.show('','','');
    flushLocalProgress();
    cloudMenu.saveSoon();
    if(!network.active)clearTraffic();
    playing = false;
    updateHorn();
    rearMirror.setActive(false);
    ride.speed = 0;
    touchControls.classList.remove("active");
    clearTouchInputs();
    el("panel").classList.add("hidden");
    el("intro").classList.remove("hidden");
    el("hud").classList.add("hidden");
  };
  el("credits-open").onclick = () => el("credits").classList.remove("hidden");
  el("credits-close").onclick = () => el("credits").classList.add("hidden");
  window.addEventListener("keydown", (e) => {
    if(phone.dialog.open&&e.code==='Escape'&&!network.recovery){
      e.preventDefault();
      if(e.repeat)return;
      if(roadLife.dialog.open)roadLife.dialog.close();
      else if(towDialog.open)towDialog.close();
      else if(chart.dialog.open)chart.dialog.close();
      else phone.back();
      return;
    }
    if (phone.dialog.open || towDialog.open || cloudMenu.dialog.open || network.recovery || roadLife.dialog.open || fuelDialog.open || chart.dialog.open) return;
    if(e.code==='Escape'&&network.assistance&&!e.repeat){assistDismiss();return}
    if (
      [
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
        "Space",
        "PageUp",
        "PageDown",
      ].includes(e.code)
    )
      e.preventDefault();
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLSelectElement
    )
      return;
    if(e.code==='KeyJ'&&playing&&!e.repeat){bedButton.click();return}
    if(e.code==="KeyL"){if(!e.repeat)startBeamPress("key");return}
    if(playing&&training.active&&(e.code==='KeyZ'||e.code==='KeyY'))training.signal(e.code==='KeyZ'?1:-1);
    if(e.code==="KeyB"&&!e.repeat&&playing)ignition.begin();
    keys.add(e.code);
    if (e.repeat) return;
    if (e.code === settings.postureKey) {
      togglePosture();
      return;
    }
    if (playing && e.code === "KeyV") {
      changeMount();
      return;
    }
    if (playing && e.code === "KeyP") {
      changePush();
      return;
    }
    if (explorationPanel.isOpen) {
      if (e.code === "Escape") explorationPanel.close();
      return;
    }
    if (e.code === "Escape") {
      if (playing) pause();
      else if (started) resume();
    }
    if (canShift()) {
      if (e.code === "PageUp") {
        deactivateCruise();
        ride.engine.requestShift(
          1,
          ride.speed,
          ride.spec,
          ride.topSpeed,
        );
      }
      if (e.code === "PageDown") {
        deactivateCruise();
        ride.engine.requestShift(
          -1,
          ride.speed,
          ride.spec,
          ride.topSpeed,
        );
      }
    }
    if (e.code === "KeyF" && playing && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault();
      interact("keyboard");
      return;
    }
    if (e.code === "KeyR" && playing && !foot.stored && !garageBusy && !network.passengerOf) {
      if(personal){training.cancel();return}
      deactivateCruise();
      crashView.reset();
      foot.reset();
      ride.recover();
      camera.initialized = false;
      notify("De volta à estrada. Boa viagem!");
    }
    if (e.code === "KeyH") updateHorn();
    if (e.code === "KeyC" && playing) toggleCamera();
    if (e.code === "KeyX" && playing && !e.repeat)
      toggleCruise(keys.has("KeyW") || keys.has("ArrowUp"));
  });
  window.addEventListener("keyup", (e) => {
    if(e.code==="KeyL")releaseBeamPress("key");
    if (e.code === "KeyF" && washInput === "keyboard") washInput = undefined;
    keys.delete(e.code);
    if (e.code === "KeyH") updateHorn();
  });
  window.addEventListener("blur", () => {
    keys.clear();
    clearTouchInputs();
    if (playing) pause();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && playing) {
      pause();
      flushLocalProgress();
      void cloudMenu.saveNow();
    }
  });
  let dragging = false,
    oldX = 0,
    oldY = 0;
  renderer.domElement.addEventListener("pointerdown", (e) => {
    dragging = true;
    oldX = e.clientX;
    oldY = e.clientY;
    renderer.domElement.setPointerCapture(e.pointerId);
  });
  renderer.domElement.addEventListener("pointermove", (e) => {
    if (dragging) {
      if(washing){
        washJet.aim(e.clientX-oldX,e.clientY-oldY);
        oldX=e.clientX;oldY=e.clientY;
        return;
      }
      camera.orbit -= (e.clientX - oldX) * 0.006;
      camera.lookVertical((e.clientY - oldY) * 0.004);
      oldX = e.clientX;
      oldY = e.clientY;
    }
  });
  renderer.domElement.addEventListener("pointerup", () => {
    dragging = false;
  });
  let resizeTimer=0;
  window.addEventListener("resize", () => {
    renderer.domElement.style.width=innerWidth+'px';
    renderer.domElement.style.height=innerHeight+'px';
    clearTimeout(resizeTimer);
    resizeTimer=window.setTimeout(()=>sizeCanvas(adaptiveResolution.scale),100);
    camera.camera.aspect = innerWidth / innerHeight;
    camera.camera.updateProjectionMatrix();
  });

  const npc = new Roadside(scene);
  const roadEvents = new RoadEvents(scene);
  ride.eventObstacles = roadEvents.hits;
  const updateDeliveryMarker = makeDeliveryMarker(scene);
  const pendingWear = new Map<VehicleId, WearDelta>();
  const plugUsage=new Map<VehicleId,PlugUsage>();
  function pendingFor(id:VehicleId){
    let wear=pendingWear.get(id);
    if(!wear){
      wear={fork:0,motor:0,pneus:0,freios:0,km:0};
      pendingWear.set(id,wear);
    }
    return wear;
  }
  const fullBattery:Battery={batteryHealth:100,batteryCharge:100};
  function activeBattery():Battery{
    if(personal)return fullBattery;
    return pendingWear.get(settings.vehicle)?.battery??ride.equipment.maintenance??fullBattery;
  }
  function adjustBattery(change:number,km=0){
    if(personal)return;
    const b=activeBattery();
    if(!km&&(!change||change>0&&b.batteryCharge>=b.batteryHealth||change<0&&b.batteryCharge<=0))return;
    const wear=pendingFor(settings.vehicle);
    const next=wear.battery??={batteryHealth:b.batteryHealth,batteryCharge:b.batteryCharge};
    applyBattery(next,change,km);
  }
  function receiveAssistance(receipt:AssistanceReceipt){
    if(localProgress().read().data.batteryAssists?.includes(receipt.id))return true;
    try{
      flushLocalProgress();
      localProgress().update(data=>{
        if(data.batteryAssists?.includes(receipt.id))return;
        const state={...data.career,job:null,cooldowns:[]};
        const battery=editMaintenance(state,receipt.bike);
        battery.batteryCharge=receipt.role==='receive'?Math.min(25,battery.batteryHealth):Math.max(0,battery.batteryCharge-5);
        data.batteryAssists=[...(data.batteryAssists??[]),receipt.id].slice(-32);
      });
      career.refreshBank();refreshCareer();
      cloudMenu.saveSoon();
      return true;
    }catch{
      notify('Não foi possível guardar a assistência. Reconecte à sala para tentar novamente.');
      return false;
    }
  }
  function finishPlugTrip(id:VehicleId){
    if(plugUsage.get(id)?.stop(performance.now())){
      const wear=pendingFor(id);
      wear.shortCycles=(wear.shortCycles??0)+1;
    }
  }
  const parkedBikes=new ParkedBikes(scene);
  let garageBusy=false,lastParkingKey='',autoParkAttempt='',lastFleetUpdate=-Infinity;
  const garageOwner=()=>network.session?.id??'solo';
  function appearance(id:VehicleId){
    const g=career.state.garage[id];
    return {color:g?.color??bikeColors[id],cargo:g?.box,dirt:dirtLevels[id],
      finish:g?.finish,rimColor:g?.rimColor,boxColor:g?.boxColor,mirrors:g?.mirrors,kit:g?.kit};
  }
  function courierAppearance(bike:VehicleId){
    const {color,kit,finish,boxColor,rimColor,mirrors}=appearance(bike);
    return {bike,color,kit,finish,boxColor,rimColor,mirrors};
  }
  const deliveries=new CourierRoutes(courierAppearance,world.courierWalls);
  function prepareLoans(){
    const c=career.state.carrier;
    const riders=c?c.crew.map(({bike})=>({...courierAppearance(bike),name:c.name,vest:c.color})):[];
    return traffic.couriers.prepareLoans(riders,root=>warmCourier(root,renderer,camera.camera,scene));
  }
  function prepareDeliveries(){
    deliveries.update(career.state.carrier,(career.state.finance?.time??0)+needsSeconds*1000);
    traffic.couriers.prepare(deliveries.poses);
  }
  let soloBed:import('./parking.mjs').Bed|undefined;
  function fleetPlayers():Fleet[]{
    if(network.active)return network.parking;
    const id=settings.vehicle;
    return [{owner:'solo',name:'Você',bed:soloBed,list:career.state.finance?.parking?.list??[],
      active:foot.stored?null:{id,x:ride.x,z:ride.z,heading:ride.heading,style:appearance(id)}}];
  }
  function parkedNear(){
    if(foot.mode!=='WALKING'||network.passengerOf||friendBike||lentHere)return;
    return fleetPlayers().find(p=>p.owner===garageOwner())?.list.find(v=>
      career.state.owned.includes(v.id)&&Math.hypot(foot.x-v.x,foot.z-v.z)<1.55);
  }
  function updateParking(){
    const players=fleetPlayers();
    parkedBikes.update(players,person(),garageOwner(),v=>({...appearance(v.id),registration:registration(v.id)}));
    const shared:typeof obstacles=[];
    for(const p of players){
      const v=p.active;
      if(v&&p.owner!==garageOwner()&&lots.some(row=>row.some(b=>inBay(v,b))))
        shared.push({x:v.x,z:v.z,halfX:.24,halfZ:1.05,r:1.1,angle:v.heading});
    }
    ride.eventObstacles=parkedBikes.hits.length||shared.length?roadEvents.hits.concat(parkedBikes.hits,shared):roadEvents.hits;
  }
  async function garageAction(request:ParkingRequest){
    if(friendBike||lentHere)throw Error('Aguarde a devolução da moto.');
    if(garageBusy)throw Error('Aguarde a operação anterior.');
    const {id,action,home}=request;
    if(impounded(career.state,id)||request.replace&&impounded(career.state,request.replace))throw Error('Moto apreendida. Regularize as parcelas no Monetra.');
    if(lent(career.state,id)||request.replace&&lent(career.state,request.replace))throw Error('Moto emprestada à transportadora.');
    if(!career.state.owned.includes(id)||foot.mode!=='WALKING'||ride.fallen||network.passengerOf||network.hasPassenger)
      throw Error('Pare e desça da moto antes de usar a garagem.');
    if(action!=='take'&&action!=='load'&&action!=='unload'&&currentGarage()?.index!==home)throw Error('Entre na garagem.');
    if(career.state.job&&(action==='take'?career.state.job.vehicle!==id:career.state.job.vehicle===id||career.state.job.vehicle===request.replace))
      throw Error('Conclua o trabalho antes de mover a moto.');
    if(request.fee&&request.fee>career.state.money)throw Error('Saldo insuficiente.');
    const players=fleetPlayers(),mine=players.find(p=>p.owner===garageOwner());
    if(!mine)throw Error('Aguarde a sincronização.');
    request.style=appearance(id);
    const result=move(players,mine.owner,foot,request);
    if(action==='unload'){
      const drop=result.list.find(v=>v.id===id)!;
      const surface=ground(drop.x,drop.z);
      if(Math.abs(surface-ride.y)>.7||waterSurfaceAt(drop.x,drop.z)!==undefined||
         nearbyObstacles().some(o=>storyHeight(o,surface,surface+1.4)&&blocked(o,drop.x,drop.z,1.1)))
       throw Error('Procure um espaço livre atrás da Saveiro.');
    }
    garageBusy=true;
    try{
      if(network.active){
        await network.garage({...request,style:{...request.style,registration:registration(id)}});
        const confirmed=network.parking.find(p=>p.owner===mine.owner);
        if(!confirmed)throw Error('Aguardando reconexão.');
        result.active=confirmed.active;
      }else{
        const travel=foot.snapshot(ride);
        if(result.active)Object.assign(travel,{id:result.active.id,bx:result.active.x,bz:result.active.z,
          bh:result.active.heading,by:ground(result.active.x,result.active.z)});
        if(!result.active||action==='take')travel.engineRunning=false;
        career.changeNow(s=>{
          if(JSON.stringify(s.finance?.parking)!==JSON.stringify(career.state.finance?.parking))
            throw Error('Garagem alterada. Abra o menu novamente.');
          const f=ledger(s);
          f.parking={list:result.list,stored:!result.active,receipt:f.parking?.receipt};
          if(result.charge)chargeTransport(s,{key:crypto.randomUUID(),amount:result.charge});
        },undefined,validateSoloPosition(travel));
        soloBed=result.bed;
      }
      foot.stored=!result.active;
      if(foot.stored){ride.engine.stop();headlightOn=false;setBeam(false);ride.speed=0}
      if(action==='take'&&result.active){
        autoParkAttempt=home+':'+lots[home].findIndex(b=>inBay(result.active!,b));
        const v=result.active;
        if(id!==settings.vehicle)chooseVehicle(id);
        ride.x=v.x;ride.z=v.z;ride.heading=v.heading;ride.y=ground(v.x,v.z);
        ride.speed=0;ride.engine.stop();ride.contact();
        hideVehicle(bike,false);
        refreshCareer();
      }
      updateParking();
      saveTravel();
      if(action==='draw'||action==='swap'||action==='park'||action==='transport'){
        const placed=fleetPlayers().find(p=>p.owner===mine.owner)?.list.find(v=>v.id===id);
        if(placed&&Math.abs(foot.x-placed.x)<1.42&&Math.abs(foot.z-placed.z)<.55){
          foot.disembark(placed.x,placed.z-1.08,0,nearbyObstacles(),world.homes[home].y);
          saveTravel();
        }
      }
      if(action!=='take')notify(action==='store'?'Moto guardada':action==='swap'?'Moto trocada · V para montar':action==='transport'?'Transporte concluído · −'+cash(result.charge):'Moto estacionada · V para montar');
    }finally{garageBusy=false}
  }
  function selectParked(push:boolean){
    const target=parkedNear();
    if(!target||foot.near(ride)&&Math.hypot(foot.x-ride.x,foot.z-ride.z)<Math.hypot(foot.x-target.x,foot.z-target.z))return false;
    void garageAction({id:target.id,home:target.home??0,action:'take'}).then(()=>{
      if(push)foot.push(ride,nearbyObstacles());
      else if(foot.mount(ride,nearbyObstacles())){keys.clear();clearTouchInputs()}
    }).catch(e=>notify(e.message));
    return true;
  }
  function checkParking(now:number){
    const home=playing&&!foot.stored&&!career.state.job&&currentGarage();
    const slot=home?home.bays.findIndex(b=>inBay(ride,b)):-1;
    if(settings.vehicle==='saveiro'||!home||slot<0)autoParkAttempt='';
    else if(!garageBusy&&autoParkAttempt!==home.index+':'+slot){
      autoParkAttempt=home.index+':'+slot;
      void garageAction({id:settings.vehicle,home:home.index,action:'park'}).catch(e=>{
        notify(e.message);
        if(network.active)setTimeout(()=>{autoParkAttempt=''},1000);
      });
    }
    if(now-lastFleetUpdate>180){
      updateParking();lastFleetUpdate=now;
      if(network.active&&roadLife.isGarageActive()){
        const key=JSON.stringify(network.parking.map(p=>[p.owner,p.list,p.active&&lots.flat().findIndex(b=>inBay(p.active!,b))]));
        if(lastParkingKey&&lastParkingKey!==key)roadLife.refreshGarage();
        lastParkingKey=key;
      }
    }
  }
  const roadLife = careerUI(
    career,
    npc,
    world.shops,
    world.depots,
    world.convenienceStores,
    world.dealers,
    () => settings.vehicle,
    () =>
      playing && !network.passengerOf &&
      (foot.riding || (foot.mode === "WALKING" && (foot.near(ride) ||
        ((career.state.job?.profession==='guide'||career.state.job?.profession==='mechanic')&&Math.hypot(ride.x-foot.x,ride.z-foot.z)<25))) || !!housing()) &&
      !ride.burnoutSpeed &&
      Math.abs(ride.speed) < 0.5 &&
      !ride.fallen,
    () => ({ x: person().x, z: person().z, name: "Você" }),
    () => {
      pause();
      el("panel").classList.add("hidden");
    },
    () => {if(phone.dialog.open)phone.refresh();else resume()},
    notify,
    refreshCareer,
    renderer,
    () => bikeColors[settings.vehicle],
    {players:fleetPlayers,owner:garageOwner,run:garageAction},
    (id) => {
      if (id !== settings.vehicle) return undefined;
      const current = equipment(career.state, id), wear = pendingWear.get(id);
      return {
        motor: Math.max(0, current.motor - (wear?.motor ?? 0)),
        freios: Math.max(0, current.freios - (wear?.freios ?? 0)),
        pneus: Math.max(0, current.pneus - (wear?.pneus ?? 0)),
      };
    },
    () => !network.connecting && (!network.active || network.connected),
    cloudMenu.usedMarket,
    housing,canRestAlone,()=>fatiguePaused,{
      backpack:()=>backpackFor(settings.parts),
      walking:()=>foot.mode==='WALKING'&&!network.passengerOf,
      seatFree:()=>!network.hasPassenger&&!network.passengerOf,
      shower:()=>{bike.riderRig.clothingDirt.value=0;saveDirt(dirtLevels,0)},
    },world.workplaces,i=>world.homes.find(h=>h.index===i)?.group.name??"Casa "+i,
    place=>{
      if(personal||garageBusy||network.passengerOf||ride.fallen||Math.abs(ride.speed)>=.5)return;
      if(place==='Garagem'){
        const home=currentGarage();
        if(!home)return;
        const parked=fleetPlayers().find(p=>p.owner===garageOwner())?.list
          .filter(v=>home.inGarage(v)&&career.state.owned.includes(v.id))
          .sort((a,b)=>Math.hypot(a.x-foot.x,a.z-foot.z)-Math.hypot(b.x-foot.x,b.z-foot.z))[0];
        if(!foot.stored&&home.inGarage(ride)&&(!parked||foot.near(ride)))return settings.vehicle;
        return parked?.id;
      }
      if(place==='Mochila'&&parkedNear())return parkedNear()?.id;
      if(!foot.stored&&((place==='Oficina'&&foot.riding)||(foot.mode==='WALKING'&&foot.near(ride))))return settings.vehicle;
    },
    id=>plugUsage.get(id)?.hot(performance.now())??false,
  );
  const camp=camping(career,network,foot,
    ()=>foot.mode==='WALKING'&&!personal&&!ride.fallen&&!network.passengerOf&&!garageBusy&&!network.assistance,
    ()=>foot.stored?nearbyObstacles():[...nearbyObstacles(),{x:ride.x,z:ride.z,r:1}],notify);
  const drawCamps=campView(scene,camera.camera);
  roadLife.bindCamp(camp,cloudMenu.campReady);
  remoteRiders.campSeat=camp.seat;
  function borrowSchoolBike(){
    if(personal||lentHere||garageBusy||network.passengerOf||network.hasPassenger)return false;
    flushLocalProgress();
    const loan=createBike('cg150','DTR1A50');
    markSchoolBike(loan);
    useTemporaryBike(loan,schoolRide(),foot.stored);
    foot.reset();headlightOn=true;setBeam(false,ride.spec.id);
    el('vehicle-current').textContent='Autoescola · CG 150 DETRAN';
    return true;
  }
  function useTemporaryBike(loan:typeof bike,temp:Ride,stored:boolean){
    loan.cargo.visible=false;
    loan.riderRig.clothingDirt.value=bike.riderRig.clothingDirt.value;
    loan.riderRig.setFemale(settings.femaleRider);
    loan.riderRig.setFullFace(settings.fullFace,settings.trailHelmet,settings.jetHelmet,settings.stormHelmet);
    dressLocalRider(loan.riderRig);
    assignLocalBikeLayer(loan.root);enableShadows(loan.root,.2);
    personal={bike,ride,stored};
    scene.remove(bike.root);
    bike=loan;ride=temp;scene.add(bike.root);
    ride.engine.onGearShift=playShift;
    foot.stored=false;crashView.reset();fallEventHandled=false;
    sound.vehicle=temp.spec.id;
    camera.initialized=false;mapHeading=NaN;keys.clear();clearTouchInputs();
  }
  function restorePersonalBike(){
    if(!personal)return;
    deactivateCruise();keys.clear();clearTouchInputs();crashView.reset();fallEventHandled=false;
    scene.remove(bike.root);disposeBike(bike);
    bike=personal.bike;ride=personal.ride;foot.stored=personal.stored;personal=undefined;
    scene.add(bike.root);sound.vehicle=settings.vehicle;sound.setStarting(false);
    camera.initialized=false;mapHeading=NaN;
    el('vehicle-current').textContent='Moto atual · '+ride.spec.name;
  }
  function returnSchoolBike(message:string,reload:boolean){
    if(!personal||friendBike)return;
    restorePersonalBike();
    headlightOn=false;setBeam(false);
    returnToSchool(foot,ride,nearbyObstacles());
    camera.initialized=false;mapHeading=NaN;refreshCareer();notify(message);
    if(!soloMode())return;
    lastOnlinePosition=undefined;
    if(!saveTravel()||!reload||career.state.job)return;
    try{
      sessionStorage.setItem('detran-return',message);
      location.reload();
    }catch{/* The scene is already restored if storage is unavailable. */}
  }
  const training=schoolView(scene,career,borrowSchoolBike,returnSchoolBike);
  network.loanStatus=()=>friendBike
    ?{loanDone:foot.mode==='WALKING',loanFuel:ride.fuel.get(ride.spec.id)}
    :{loanReady:!personal&&!lentHere&&!garageBusy&&!foot.stored&&!network.assistance&&
       !career.state.job&&foot.mode==='WALKING'&&ride.engine.running};
  network.loanChanged=event=>{
    if(event.action==='lent'){
      lentHere=true;foot.stored=true;
      ride.engine.stop();headlightOn=false;setBeam(false);
      if(foot.mode!=='WALKING')foot.disembark(ride.x,ride.z,ride.heading,nearbyObstacles(),ride.y);
      notify(event.name+' pegou sua moto ligada.');
      return;
    }
    if(event.action==='start'){
      const s=event.state;
      if(!playing||personal||garageBusy||foot.mode!=='WALKING'||career.state.job){
        network.returnLoan();return;
      }
      const temp=new Ride();
      temp.spec=getVehicle(s.vehicleId);
      temp.x=s.x;temp.y=s.y;temp.z=s.z;temp.heading=s.heading;
      temp.engine.reset(temp.spec.idleRpm);temp.engine.ignition='running';temp.contact();
      if(s.gear!==undefined&&s.gear>=(temp.spec.id==='saveiro'?-1:0)&&s.gear<=temp.spec.gears)temp.gear=s.gear;
      if(event.fuel!==undefined)temp.fuel.limitTo(s.vehicleId,event.fuel);
      const stored=foot.stored;
      foot.stored=false;
      if(!foot.mount(temp,nearbyObstacles(undefined,event.owner))){
        foot.stored=stored;network.returnLoan();notify('Aproxime-se pela lateral da moto.');return;
      }
      flushLocalProgress();
      friendBike={color:s.color,ignition,light:headlightOn,beam:highBeam};
      const loan=createBike(s.vehicleId,s.registration);
      loan.applyStyle(s);if(s.color)applyBikeColor(loan,s.color);
      Object.assign(temp.equipment,{kit:s.kit,mirrors:s.mirrors,rimColor:s.rimColor,boxColor:s.boxColor,finish:s.finish});
      loan.dirt.value=s.dirt??0;
      useTemporaryBike(loan,temp,stored);
      ignition=new Ignition();ignition.inserted=true;headlightOn=!!s.headlightOn;setBeam(!!s.highBeam,ride.spec.id);
      deactivateCruise();
      el('vehicle-current').textContent='Moto de '+event.name+' · '+ride.spec.name;
      notify('Moto de '+event.name+' · pare e desça para devolver.');
      return;
    }
    if(lentHere){
      lentHere=false;foot.stored=impounded(career.state,settings.vehicle);
      if(event.state){
        const {x,y,z,heading}=event.state;
        Object.assign(ride,{x,y,z,heading,speed:0});ride.contact();
        if(event.fuel!==undefined)ride.fuel.limitTo(ride.spec.id,event.fuel);
        notify('Sua moto foi devolvida com o motor desligado.');
      }
    }
    if(!friendBike||!personal)return;
    const drop=event.state?.walker??ride;
    restorePersonalBike();
    ignition=friendBike.ignition;headlightOn=friendBike.light;setBeam(friendBike.beam);friendBike=undefined;
    if(foot.mode!=='WALKING')foot.disembark(drop.x,drop.z,drop.heading,nearbyObstacles(),drop.y);
    notify('Moto devolvida. Sua moto continua onde você a deixou.');
  };
  roadLife.bindSchool(training);
  roomChanged=()=>roadLife.roomChanged();
  const petToggle = el("pet-active") as HTMLInputElement;
  petToggle.onchange = () => {
    if (caramelosMission.petUnlocked)
      void career.change((s) => {
        s.pet = petToggle.checked;
      });
  };
  el("backpack").onclick = () => roadLife.backpack();
  el("journeys").onclick = () => roadLife.manage();

  function saveWear(id: VehicleId, immediate = false) {
    if (!pendingWear.has(id)) return;
    const edit: Parameters<typeof career.change>[0] = (s) => {
      const wear = pendingWear.get(id);
      if (!wear) return;
      if(!s.owned.includes(id))return;
      const g = equipment(s, id);
      if(wear.battery)Object.assign(editMaintenance(s,id),wear.battery);
      let extra=0;
      if((wear.km>0||wear.idleSeconds||wear.shortCycles)){
        const oil=editMaintenance(s,id);
        wearPlug(id,oil,wear.km,wear.idleSeconds??0,wear.shortCycles??0);
        consumeOil(id,oil,wear.km,wear.highKm??0,g.motor);
        extra=oilEffects(id,oil).extraWear;
      }
      g.km = (g.km ?? 0) + wear.km;
      g.forkCondition = Math.max(0, (g.forkCondition ?? 100) - wear.fork);
      for (const k of ["motor", "pneus", "freios"] as const) {
        const previous = g[k];
        g[k] = k==='motor'?oilMotorWear(previous,wear.motor,extra):Math.max(0,previous-wear[k]);
        if (previous > criticalCondition && g[k] <= criticalCondition)
          notify("Condição crítica · " + k);
      }
    };
    const done = () => {
      pendingWear.delete(id);
      refreshCareer();
    };
    if (immediate) career.changeNow(edit, done);
    else
      void career
        .change(edit, done)
        .catch(() => notify("Falha ao salvar quilometragem e desgaste"));
  }
  const serviceButton = touchControls.querySelector<HTMLButtonElement>(
    "[data-touch=refuel]",
  )!;
  const footButton = document.createElement("button"),
    bedButton = document.createElement("button"),
    pushButton = document.createElement("button"),
    carpoolButton = document.createElement("button");
  for (const btn of [footButton, pushButton, carpoolButton, bedButton]) {
    btn.hidden = true;
    btn.type = "button";
    el("hud").append(btn);
    btn.className = "travel-action";
  }
  bedButton.style.marginTop='9rem';
  function bedAction(){
    if(!playing||leavingCabin()||foot.mode!=='WALKING'||ride.fallen||foot.stored||garageBusy||network.passengerOf||
       network.hasPassenger||personal||friendBike||lentHere||career.state.job||network.assistance)return;
    if(bike.pickup&&Math.hypot(foot.x-ride.x,foot.z-ride.z)<3.4)return 'own';
    const driver=nearbyDriver();
    const state=driver&&remoteRiders.peers.get(driver)?.frames.at(-1)?.state;
    if(driver&&state&&state.vehicleId==='saveiro'&&(state.bed?.length??0)<bedCapacity&&settings.vehicle!=='saveiro'&&
       Math.hypot(state.x-ride.x,state.z-ride.z)<7)return driver;
  }
  bedButton.onclick=()=>{
    const target=bedAction();
    if(!target)return;
    if(target!=='own'){network.carpool(target,true);return}
    const mine=fleetPlayers().find(p=>p.owner===garageOwner());
    if(!mine)return;
    const dialog=document.createElement('dialog');dialog.className='career-dialog';
    document.body.append(dialog);pause();el('panel').classList.add('hidden');
    dialog.onclose=()=>{dialog.remove();resume()};
    const title=document.createElement('h2');title.textContent='Caçamba da Saveiro';dialog.append(title);
    const hint=document.createElement('p');dialog.append(hint);
    const home=lots.findIndex((row,i)=>ownsHome(career.state,i)&&!career.state.finance?.leases[i]&&row.some(b=>Math.hypot(ride.x-b.x,ride.z-b.z)<=8));
    function option(text:string,run:()=>void){
      const btn=document.createElement('button');btn.textContent=text;btn.onclick=run;dialog.append(btn);
    }
    const bed=mine.bed??[];
    title.textContent+=' · '+bed.length+'/'+bedCapacity;
    hint.textContent=bed.length===bedCapacity?'Caçamba cheia. Deixe espaço atrás do carro para descarregar.':
      'Carregue uma moto próxima ou pare junto à sua garagem. Para levar a moto de um amigo, entre no carro e peça para ele escolher a carona com moto.';
    for(const id of career.state.owned){
      if(id==='saveiro'||impounded(career.state,id)||lent(career.state,id))continue;
      const parked=mine.list.find(v=>v.id===id);
      const loaded=bed.some(b=>!b.passenger&&b.id===id);
      if(!loaded&&(bed.length>=bedCapacity|| (parked?Math.hypot(ride.x-parked.x,ride.z-parked.z)>7:home<0)))continue;
      option((loaded?'Descarregar ':'Carregar ')+getVehicle(id).name,()=>{
        void garageAction({id,action:loaded?'unload':'load',home:Math.max(0,home)})
         .then(()=>dialog.close()).catch(e=>hint.textContent=e.message);
      });
    }
    option('Fechar',()=>dialog.close());dialog.showModal();
  };
  footButton.onclick = changeMount;
  pushButton.onclick = changePush;
  carpoolButton.classList.add("carpool-action");
  carpoolButton.onclick = changeCarpool;
  let taxiPassenger:ReturnType<typeof createRider>|undefined;
  let taxiPassengerActive=false;
  const passengerPosition = new T.Vector3();
  const cabinPassenger=new CabinPassenger();
  const leavingCabin=()=>!!cabinPassenger.driver&&!network.passengerOf;
  function nearbyLoan(){
    if(!network.connected||foot.mode!=='WALKING'||personal||lentHere||ride.fallen||garageBusy||
       network.passengerOf||network.hasPassenger||network.assistance||career.state.job)return;
    let closest=1.55,owner:string|undefined;
    for(const [id,p] of remoteRiders.peers){
      const s=p.frames.at(-1)?.state;
      if(!p.connected||!s?.canBorrow||Math.abs(foot.y-s.y)>.8)continue;
      const d=Math.hypot(foot.x-s.x,foot.z-s.z);
      if(d<=closest){closest=d;owner=id}
    }
    return owner;
  }
  function nearbyDriver() {
    if (!network.connected || foot.mode !== "WALKING" || ride.fallen||lentHere||personal) return;
    let nearest = 2.8, driverId: string | undefined;
    for (const [id, peer] of remoteRiders.peers) {
      const rider = peer.frames.at(-1)?.state;
      if (!peer.connected || !rider || rider.borrowed || rider.walker || rider.fallen || rider.passengerOf ||
          rider.vehicleId === "caloi" || Math.abs(rider.speed) > 1 || (rider.burnoutSpeed ?? 0) > .2) continue;
      const distance = Math.hypot(foot.x - rider.x, foot.z - rider.z);
      if (Math.abs(foot.y - rider.y) <= 1.5 && distance <= nearest) {
        nearest = distance;
        driverId = id;
      }
    }
    return driverId;
  }
  function changeCarpool() {
    if(leavingCabin())return;
    if(assistanceLocked()){cancelPhysicalAssistance();return}
    if (!playing || !network.connected) return;
    if (network.passengerOf) return network.carpool();
    const owner=nearbyLoan();
    if(owner)return network.borrow(owner);
    if(career.state.job?.profession==='taxi')return notify('Conclua a corrida de mototáxi primeiro');
    const driver = nearbyDriver();
    if (driver) network.carpool(driver);
  }
  function nearbyObstacles(pushingWith?:string,borrowFrom?:string) {
    const hits = obstacles.concat(ride.eventObstacles,police.hits);
    if (npc.site) hits.push({ ...npc.site, r: 0.65 });
    for (const [id,p] of remoteRiders.peers) {
      if(id!==borrowFrom&&!p.frames.at(-1)?.state.stored)hits.push({
        x: p.bike.root.position.x,
        z: p.bike.root.position.z,
        r: id===pushingWith?0.3:0.6,
      });
      const w = p.frames.at(-1)?.state.walker;
      if (w) hits.push({ x: w.x, z: w.z, r: 0.23 });
    }
    return hits;
  }
  let lifting: {crash:typeof ride.crash;elapsed:number;duration:number;upright:T.Quaternion}|undefined;
  function changeMount() {
    if(leavingCabin())return;
    if(camp.seat())return notify('Levante da cadeira primeiro.');
    if(assistanceLocked()){cancelPhysicalAssistance();return}
    if(lentHere)return notify('Sua moto está com outro jogador.');
    if(personal&&!friendBike){training.cancel();return}
    if(friendBike&&!foot.riding)return;
    if (!playing || crashView.active) return;
    if(garageBusy||(!network.passengerOf&&!friendBike&&selectParked(false)))return;
    if (network.passengerOf) {
      changeCarpool();
      return;
    }
    if (!foot.riding && !foot.near(ride)) return;
    deactivateCruise();
    if (ride.fallen) {
      if (foot.riding || !foot.near(ride) || !ride.crash?.bike.sleeping) return;
      lifting??={
        crash:ride.crash,elapsed:0,duration:.3+Math.max(0,(ride.spec.mass??100)-125)*.013,
        upright:new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),ride.heading)
      };
      return;
    }
    if (!foot.mount(ride, nearbyObstacles())) return;
    aeroPosture.cancel();
    rearBrakeTuckContext = false;
    ignition.cancel();ride.engine.cancelStarter();
    sound.setStarting(false);

    ride.drift.reset();
    updateHorn();
    keys.clear();
    clearTouchInputs();
  }
  let pushClutch=false,pushEffort=0;
  let failedBump:VehicleId|undefined;
  const reverseTouch=touchControls.querySelector<HTMLButtonElement>('[data-touch="push"]')!;
  const assistView=assistanceUi(scene,assistAction,assistDismiss);
  let cancelledAssist='',assistMotion:Pick<AssistanceFrame,'forward'|'move'>={forward:false,move:false};
  const assistanceLocked=()=>network.assistance?.phase==='active'&&network.assistance.kind==='jump';
  function cancelPhysicalAssistance(){
    if(network.assistance?.phase==='active'&&cancelledAssist!==network.assistance.id){
      cancelledAssist=network.assistance.id;network.answerAssistance('cancel');
    }
  }
  function assistDismiss(){
    const active=network.assistance;
    if(active)network.answerAssistance(active.phase==='pending'&&!active.requester?'decline':'cancel');
  }
  function assistCandidate(){
    if(!playing||!network.connected||!network.supportsAssistance||network.assistance||personal||foot.stored||
      network.passengerOf||network.hasPassenger||ride.fallen)return;
    const jump=(!network.assistAccount||network.cloudAssistance)&&activeBattery().batteryCharge<15&&
      !ride.engine.running&&Math.abs(ride.speed)<=.12;
    function nearest(kind:'jump'|'push'){
      const from=kind==='jump'?ride:foot;
      let best=kind==='jump'?4:3;
      let candidate:{kind:'jump'|'push';name:string;peer:string}|undefined;
      for(const [id,p] of remoteRiders.peers){
        const state=p.frames.at(-1)?.state;
        if(!p.connected||p.assistVersion!==assistanceVersion||!state||state.fallen||state.stored||state.passengerOf||state.schoolBike||
          (kind==='jump'?(state.rpm??0)<=0||Math.abs(state.speed)>.12:!state.walker||!!state.rpm||!Number.isFinite(bumpSpeed(state.vehicleId))))continue;
        const d=Math.hypot(from.x-state.x,from.y-state.y,from.z-state.z);
        if(d<=best){best=d;candidate={kind,name:p.name,peer:id}}
      }
      return candidate;
    }
    return (jump?nearest('jump'):undefined)??(foot.mode==='WALKING'?nearest('push'):undefined);
  }
  let assistanceSending=false;
  function assistAction(){
    const active=network.assistance;
    const candidate=assistCandidate();
    if(assistanceSending||!candidate&&!(active?.phase==='pending'&&!active.requester))return;
    const send=()=>{
      if(active?.phase==='pending'&&!active.requester&&network.assistance?.id===active.id)network.answerAssistance('accept');
      else if(candidate)network.requestAssistance(candidate.peer,candidate.kind);
    };
    if(!network.assistAccount||(active?.kind??candidate?.kind)!=='jump'){send();return}
    assistanceSending=true;
    flushLocalProgress();
    void cloudMenu.assistReady().then(ready=>{
      if(ready)send();else notify('Sincronize o Moto Trail Cloud antes de usar a chupeta.');
    }).catch(()=>notify('Não foi possível confirmar a bateria na nuvem.'))
      .finally(()=>{assistanceSending=false});
  }
  function changePush() {
    if(leavingCabin())return;
    if(camp.seat())return;
    if(assistanceLocked()){cancelPhysicalAssistance();return}
    if(personal)return;
    if (playing && !ride.fallen && !network.passengerOf && !garageBusy && !selectParked(true)) foot.push(ride, nearbyObstacles());
  }
  function crashPose() {
    if (!ride.fallen || !ride.crash) return;
    bike.body.updateWorldMatrix(true, false);
    bike.rider.updateWorldMatrix(true, false);
    const transform = (o: T.Object3D) => ({
      p: o.getWorldPosition(new T.Vector3()).toArray(),
      q: o.getWorldQuaternion(new T.Quaternion()).toArray(),
    });
    return { bike: transform(bike.body), rider: transform(bike.rider) };
  }
  function onlineRpm() {
    if (!ride.engine.running || foot.stored || ride.fuel.get(ride.spec.id) <= 0) return 0;
    return Math.min(ride.spec.redlineRpm, Math.max(0, ride.engine.rpm));
  }

  function networkPose() {
    if (!network.connected || !foot.riding)
      return;
    const { stand, rise, sideLean, brace, absorption } = ride.posture;
    return { stand, rise, sideLean, brace, absorption };
  }
  function walkerPose() {
    if (!foot.riding)
      return {
        x: foot.x,
        y: foot.y,
        z: foot.z,
        heading: foot.heading,
        blend: foot.blend,
        phase: foot.phase % (Math.PI * 2),
        side: foot.side,
        stride: foot.stride,
        hold: foot.hold,
      };
  }
  function blackout(){
    if(personal)training.cancel();
    const home=recoveryHome(person(),world.homes,career.state);
    let cause='sono';
    let charge:number|null=null;
    try{
      career.changeNow(s=>{
        advanceCalendar(s,needsSeconds);
        advanceNeeds(needs(s),needsSeconds,fatiguePaused);
        chairRest(needs(s),seatedSeconds);seatedSeconds=0;
        const n=needs(s);
        if(n.water<=0||n.food<=0)cause=n.water<=0?'sede':'fome';
        charge=recoverFromExhaustion(s,canRestAlone(),fatiguePaused);
      });
      needsSeconds=0;
    }catch{notify('Não foi possível salvar o descanso.');return}
    if(charge===null)return;
    deactivateCruise();keys.clear();clearTouchInputs();accumulator=0;
    crashView.reset();fallEventHandled=false;
    const parking=home.bays.find(b=>!fleetPlayers().some(p=>p.list.some(v=>inBay(v,b))))??home.garage;
    ride.x=parking.x;ride.z=parking.z;ride.y=ground(ride.x,ride.z);
    ride.heading=home.bay.heading;ride.liftHere();ride.engine.stop();
    world.setHomeAccess(index=>ownsHome(career.state,index));
    world.update(ride.x,ride.z,performance.now());
    const wake=home.bedside;
    foot.disembark(wake.x,wake.z,Math.PI,nearbyObstacles(),home.y);
    camera.initialized=false;mapHeading=NaN;
    saveTravel();syncGps();
    notify('Você desmaiou de '+cause+' · '+home.group.name+' · −'+cash(charge)+' · Coma e beba água');
  }
  function saveTravel() {
    if(personal||!started||network.active||network.connecting||ride.fallen||ride.airborne)return;
    const position=validateSoloPosition(foot.snapshot(ride));
    if(!position)return;
    if(lastOnlinePosition){
      const before=lastOnlinePosition;
      const displacement=position.walking
        ?Math.hypot(position.x-(before.walking?before.x:before.bx),position.z-(before.walking?before.z:before.bz))
        :Math.hypot(position.bx-before.bx,position.bz-before.bz);
      if(displacement<1)return;
    }
    try{
      localProgress().update(data=>{data.soloPosition=position});
      lastOnlinePosition=undefined;
      return true;
    }catch{}
  }
  const pumpInReach = () =>
    !friendBike && !lentHere && !network.passengerOf && foot.mode === "WALKING" &&
    world.pumps.some(
      (p) =>
        Math.hypot(p.x - foot.x, p.z - foot.z) <= 3 &&
        Math.hypot(p.x - ride.x, p.z - ride.z) <= 9,
    );
  const washInReach = () => !foot.stored && !network.passengerOf && foot.mode === "WALKING"
    ? washStation(world.washBays,ride.x,ride.z,foot.x,foot.z) : undefined;
  const fuelDialog = document.createElement("dialog");
  fuelDialog.className = "career-dialog";
  fuelDialog.innerHTML = `
    <form method="dialog">
      <h2>Abastecer</h2>
      <label>Valor (R$) <input type="text" inputmode="decimal" autocomplete="off" required></label>
      <p></p>
      <div class="pump-presets" role="group" aria-label="Valores rápidos">
        <button type="button" data-cents="1000">R$ 10</button>
        <button type="button" data-cents="2000">R$ 20</button>
        <button type="button" data-cents="5000">R$ 50</button>
        <button type="button" class="pump-full">Completar tanque</button>
      </div>
      <output aria-live="polite"></output>
      <button type="submit">Confirmar pagamento</button>
      <button type="button" class="pump-cancel">Cancelar</button>
    </form>`;
  document.body.append(fuelDialog);
  const amount = fuelDialog.querySelector("input")!,
    price = fuelDialog.querySelector("p")!,
    volume = fuelDialog.querySelector("output")!,
    presets = Array.from(fuelDialog.querySelectorAll<HTMLButtonElement>("[data-cents]")),
    fillTank = fuelDialog.querySelector<HTMLButtonElement>(".pump-full")!,
    confirmFuel = fuelDialog.querySelector<HTMLButtonElement>("button[type=submit]")!;
  const pumpEstimate = () => pumpQuote(
    capacities[settings.vehicle] - ride.fuel.get(ride.spec.id),
    career.state.money, pumpCents(amount.value),
  );
  const displayVolume = () => {
    const {limit,fullCents,valid,liters}=pumpEstimate();
    for(const button of presets){
      button.disabled = pumpBusy || Number(button.dataset.cents)>limit;
    }
    fillTank.disabled = pumpBusy || !fullCents || fullCents>limit;
    fillTank.textContent = "Completar tanque · "+cash(fullCents/100)
      +(fullCents>limit?" · saldo insuficiente":"");
    price.textContent = cash(GAS_PRICE)+"/L · Máximo "+cash(limit/100);
    volume.textContent = valid ? "Gasolina · "+formatLiters(liters)
      : pumpCents(amount.value)>limit ? "Valor acima do limite" : "Informe um valor em reais e centavos";
    confirmFuel.disabled = !valid || pumpBusy;
  };
  const setPumpAmount = (cents:number) => {
    amount.value = (cents/100).toFixed(2).replace(".",",");
    displayVolume();
  };
  amount.oninput = displayVolume;
  for(const button of presets)button.onclick=()=>setPumpAmount(Number(button.dataset.cents));
  fillTank.onclick=()=>setPumpAmount(pumpEstimate().fullCents);
  fuelDialog.querySelector<HTMLButtonElement>(".pump-cancel")!.onclick =
    () => fuelDialog.close();
  let touchServiceHeld = false, pumpBusy = false;

  // Consume each press once. Only washing continues while the button is held.
  function interact(source: "keyboard" | "gamepad") {
    if (!playing || network.recovery || explorationPanel.isOpen || document.querySelector("dialog[open]")) return;
    if(nearbyLoan())return changeCarpool();
    if (!story.ui.prompt.hidden) return story.interact();
    if (pumpInReach()) return openPump();
    if (bike.dirt.value > 0 && washInReach()) {
      washInput = source;
      return;
    }
    if (nearbyCaramelo) return collectNearbyCaramelo();
    const pitch=!roadLife.prompt.hidden&&roadLife.isCampSetup();
    if (!roadLife.prompt.hidden&&!pitch) return roadLife.open();
    if ((network.assistance?.phase === "pending" && !network.assistance.requester) || assistCandidate())
      return assistAction();
    if (network.passengerOf || nearbyDriver()) return changeCarpool();
    if (pitch) roadLife.open();
  }
  function openPump() {
    const {limit} = pumpEstimate();
    if (!limit) {
      notify("Tanque cheio ou saldo insuficiente");
      return;
    }
    setPumpAmount(limit);
    fuelDialog.showModal();
    amount.select();
    keys.clear();
    clearTouchInputs();
  }
  fuelDialog.querySelector("form")!.onsubmit = async (e) => {
    e.preventDefault();
    if (pumpBusy || !pumpInReach()) return;
    const {valid,liters}=pumpEstimate();
    if(!valid){displayVolume();return}
    pumpBusy = true;
    displayVolume();
    try {
      const bought = await ride.fuel.buy(settings.vehicle,liters);
      notify(bought>0 ? formatLiters(bought)+" abastecidos · "+cash(fuelCents(bought)/100)
        : "Tanque cheio ou saldo insuficiente");
      fuelDialog.close();
    } catch {
      notify("Falha ao salvar o abastecimento");
    } finally {
      pumpBusy = false;
      if(fuelDialog.open)displayVolume();
    }
  };
  const gearIndicator = el("gear");
  let hudTimer = 0.2,
    fuelSaveTimer = 0,
    refueling = false,
    washing = false;
  const routeCanvas = el("route-map") as HTMLCanvasElement,
    routeContext = routeCanvas.getContext("2d")!;
  const mapWater=basins.map(b=>({basin:b,outline:shoreline(b)}));
  const chartRoutes = routes.map((r) => ({
    ...r,
    bounds:new T.Box3().setFromPoints(r.points),
    points: r.points.filter((_, i) => i % 8 === 0 || i === r.points.length - 1),
  }));
  const gps = new Navigation(()=>exploration.known(interior.forestSite)),
    updateRibbon = routeRibbon(scene);
  const syncGps = () => {
    gps.update(
      person(),
      destination(career.state),
      career.state.job?.id ?? career.state.expedition?.id,
    );
    updateRibbon(gps, settings.groundRoute);
  };
  const properties=world.homes.flatMap(h=>[h.entry,h.garage]);
  const locations=enforcementSites();
  const radars=placeRadars(locations),updateRadars=radarView(scene,radars);
  const radarDay=()=>soloMode()?today(career.state):Math.floor((network.clock+startTime)/dayMs);
  const driving=()=>isDriver(foot.riding,!!network.passengerOf,ride.fallen,settings.vehicle);
  const lastCapture=new Map<typeof radars[number],number>();
  const sites=checkpointSites(locations),police=policeView(scene,sites),stop=new TrafficStop();
  let wasSuspended=false,lastSpeedRoad='',lastSpeedAt=-Infinity,policeResultUntil=0;
  const showPoliceResult=(detail:string,now:number)=>{policeResultUntil=now+6000;police.show('BLITZ · RESULTADO',detail,'')};
  function issue(details:Omit<Ticket,'time'|'paid'>,now:number):number|false{
    try{
      let issued=0;
      career.changeNow(s=>{
        const f=ledger(s),tickets=f.tickets ??= [];
        const time=Math.max(f.time+Math.round(needsSeconds*1000),(tickets[0]?.time??-1)+1);
        tickets.unshift({time,...details});issued=time;
        recordPoints(s,tickets[0]);
      });
      if(!details.violation||details.violation==='patrol'){
        lastSpeedRoad=details.road;lastSpeedAt=now;
      }
      return issued;
    }catch{notify('Não foi possível salvar a multa.');return false}
  }
  function recentSpeed(road:string,now:number){return lastSpeedRoad===road&&now-lastSpeedAt<8000}
  function cite(order:Order,violation:NonNullable<Ticket['violation']>,now:number){
    const {road,speed,limit}=order;
    // Only the competition ticket can name a borrowed vehicle in the ledger.
    const bike=violation==='competition'||career.state.owned.includes(order.bike)?order.bike:settings.vehicle;
    const details={road,bike,speed,limit,mobile:true,violation};
    if(!issue(details,now))return false;
    notify('DETRAN · '+policeReasons[violation]+' · '+cash(penalty(details)!.amount/100));
    return true;
  }
  function inspectTraffic(now:number){
    const still=Math.abs(ride.speed)<.45;
    const result=stop.tick(1/60,still);
    if(result){
      traffic.responding=undefined;
      if(result.escaped){cite(result.order,'escape',now);showPoliceResult('Você não parou · multa de '+cash(1500)+' no DETRAN',now);return}
      const suspended=wasSuspended&&license(career.state).status==='Suspensa';
      if(suspended)cite(result.order,'suspended',now);
      if(result.order.checkpoint&&!friendBike&&!personal&&overdueBikes(career.state,result.order.bike).includes(result.order.bike)){
        checkInstallments(result.order.bike);
        showPoliceResult('Moto apreendida por atraso · Pague as parcelas vencidas no Monetra',now);
        return;
      }
      if(suspended){showPoliceResult('CNH suspensa · multa registrada no DETRAN',now);return}
      const s=career.state,licenseState=license(s);
      const pending=s.finance?.tickets?.filter(t=>!t.paid&&t.bike===result.order.bike).length??0;
      const status=licenseState.status==='Não habilitado'?'Procure a autoescola de São Bento':
        licenseState.status==='Suspensa'?'CNH suspensa até '+dateLabel(licenseState.until):'CNH válida';
      showPoliceResult('Abordagem concluída · '+status+' · '+(pending?pending+' multa(s) da moto no DETRAN':'CRLV sem pendências')+' · boa viagem!',now); 
      return;
    }
    if(!stop.order){
      if(now>=policeResultUntil)police.show('','','');
      if(training.active||!isDriver(foot.riding,!!network.passengerOf,ride.fallen,ride.spec.id))return;
      stop.updatePosition(ride);
      const order=witness(ride,ride.spec.id,stop.cooldown>0?[]:traffic.patrols,sites,radarDay());
      if(!order||!stop.start(order))return;
      wasSuspended=license(career.state).status==='Suspensa';
      traffic.responding=order.id;
      sound.policeSiren();
      deactivateCruise();
      if(order.reason)cite(order,order.reason,now);
    }
    const order=stop.order!;
    police.show(order.id<0?'BLITZ · POLÍCIA':'VIATURA · POLÍCIA',
      still?'Conferindo CNH e documento da moto. Permaneça parado.':
        (order.reason?policeReasons[order.reason]+' · ':'')+'Pare por 3 s. Desobediência à ordem de parada gera multa de R$ 1.500.',
      still?Math.ceil(3-stop.stopped)+' s':'Pare em '+Math.ceil(stop.remaining)+' s');
  }
  const radarPhoto=document.createElement('figure');
  radarPhoto.style.cssText='position:fixed;right:16px;top:16px;z-index:60;margin:0;background:#111;padding:8px 8px 4px;border:2px solid #eee;box-shadow:0 8px 30px #000a;display:none;max-width:min(340px,70vw)';
  const radarImg=document.createElement('img');radarImg.alt='Foto do radar';radarImg.style.cssText='display:block;width:100%;filter:grayscale(1) contrast(1.15)';
  const radarCaption=document.createElement('figcaption');radarCaption.style.cssText='color:#eee;font:600 13px system-ui;padding:6px 2px 2px;text-align:center';
  radarPhoto.append(radarImg,radarCaption);document.body.append(radarPhoto);
  let radarPhotoTimer=0;
  function showRadarPhoto(caption:string,ticketTime:number){
   // Wait a beat so the bike model is posed in the scene before the shot.
   setTimeout(()=>captureRadarPhoto(caption,ticketTime),400);
  }
  function captureRadarPhoto(caption:string,ticketTime:number){
   try{
    // Photograph from behind and above, like the radar camera itself.
    const fx=Math.sin(ride.heading),fz=Math.cos(ride.heading);
    const cam=new T.PerspectiveCamera(45,16/9,.1,600);
    enableLocalBikeLayer(cam); // the local bike lives on its own layer
    cam.position.set(ride.x-fx*7.5+fz*4,ride.visualY+2.8,ride.z-fz*7.5-fx*4);
    cam.lookAt(ride.x,ride.visualY+.9,ride.z);
    bike.root.position.set(ride.x,ride.visualY,ride.z);
    bike.root.rotation.y=ride.heading;
    scene.add(bike.root);
    cam.updateMatrixWorld(true);
    scene.updateMatrixWorld(true);
    renderer.render(scene,cam);
    const src=renderer.domElement,shot=document.createElement('canvas');
    shot.width=640;shot.height=360;
    const ctx=shot.getContext('2d')!;ctx.filter='grayscale(1) contrast(1.15)';
    const cropH=Math.min(src.height,src.width*9/16),cropW=cropH*16/9;
    ctx.drawImage(src,(src.width-cropW)/2,(src.height-cropH)/2,cropW,cropH,0,0,shot.width,shot.height);
    radarImg.src=shot.toDataURL('image/jpeg',.82);
    saveRadarPhoto(ticketTime,radarImg.src);
    radarCaption.textContent=caption;
    radarPhoto.style.display='block';
    clearTimeout(radarPhotoTimer);
    radarPhotoTimer=setTimeout(()=>radarPhoto.style.display='none',6000);
   }catch{}
  }
  function checkSpeed(from:{x:number;z:number},now:number){
    const speed=Math.round(Math.abs(ride.speed)*3.6);
    if(!driving()||from.x===ride.x&&from.z===ride.z)return;
    for(const r of radars){
      const lane=radarCapture(r,from,ride,ride.spec.id);
      if(!lane||!activeRadar(r,radarDay())||now-(lastCapture.get(r)??-Infinity)<5000)continue;
      const details:Omit<Ticket,'time'>={road:r.track.name,bike:settings.vehicle,limit:r.limit,speed,mobile:r.mobile};
      if(lane==='outside')details.violation='outside';
      const fine=penalty(details);
      if(!fine||lane==='road'&&recentSpeed(r.track.name,now))continue;
      const ticketTime=issue(details,now);if(ticketTime===false)return;
      lastCapture.set(r,now); 
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
        renderer.domElement.animate([{filter:'brightness(2.2)'},{filter:'brightness(1)'}],250);
      const cnh=license(career.state);
      const reason=lane==='outside'?policeReasons.outside:speed+' km/h em via de '+r.limit;
      notify('DETRAN · '+reason+' · Multa de '+cash(fine.amount/100)+(cnh.status==='Suspensa'?' · CNH suspensa até '+dateLabel(cnh.until):' · Celular → DETRAN'));
      showRadarPhoto('📸 '+reason+' · multa de '+cash(fine.amount/100),ticketTime);
    }
  }
  const workSites=[...world.workplaces,...world.shops,...world.depots];
  function travelUnavailable(){
    return travelBlock(career.state)??transportUnavailable()??
      (stop.order?'Conclua a abordagem policial primeiro.':
       ride.fallen?'Levante a moto antes de viajar.':
       playing?'Abra o mapa para viajar.':undefined);
  }
  let storyRoute:import('./career').Site|null=null;
  let storyBlocks:typeof obstacles=[],lastStoryX=Infinity,lastStoryZ=Infinity;
  const story=createStory(scene,destinations(sites),{
    state:()=>career.state,save:fn=>career.changeNow(fn),
    clear:()=>{keys.clear();clearTouchInputs();ignition.cancel();ride.engine.cancelStarter();sound.setStarting(false);deactivateCruise();padHorn=false;updateHorn();accumulator=0},
    engine:()=>{void sound.startFirmino()},
    canTalk:()=>playing&&!training.active&&!network.recovery&&!network.passengerOf&&!ride.fallen&&
      !stop.order&&(!foot.riding||Math.abs(ride.speed)<.3)&&!document.querySelector('dialog[open]'),
    riding:()=>foot.riding&&!network.passengerOf&&!training.active&&!ride.fallen&&!network.recovery,
    closures:roadEvents.closures,
    traffic:(x,z)=>traffic.hasCarNear(x,z,2.3),
    blocked:(x,z)=>{
      if(Math.hypot(x-lastStoryX,z-lastStoryZ)>24){
        lastStoryX=x;lastStoryZ=z;
        storyBlocks=obstacles.filter(o=>Math.abs(o.x-x)<o.r+36&&Math.abs(o.z-z)<o.r+36);
      }
      const y=ground(x,z);
      const hit=(o:typeof obstacles[number])=>storyBlocked(o,x,z,.4)&&storyHeight(o,y,y+1.7);
      return storyBlocks.some(hit)||ride.eventObstacles.some(hit)||police.hits.some(hit);
    },
    solo:soloMode,
    morning:()=>{
      if(!soloMode())return;
      flushNeeds();
      career.changeNow(s=>advanceCalendar(s,(dayMs-ledger(s).time%dayMs+timeOfDay(7))/1000));
    },
    route:site=>{
      if(site)gps.mark(site);
      else if(storyRoute&&gps.manual===storyRoute){gps.manual=null;chart.clearDestination(storyRoute)}
      storyRoute=site;syncGps();
    },
  });
  const mapSites=[...new Set([...pois,interior.forestSite,...workSites,...world.dealers,...world.townStops,...world.washBays,...world.convenienceStores,...properties,schoolDoor])];
  const dealerSites=new Set<import('./navigation').Destination>(world.dealers);
  exploration.addServices([...mapSites,...radars]);
  const chart = worldMap(
    chartRoutes,
    {
      'Todos':mapSites,
      get 'Histórias'(){const goal=story.marker();return goal?[goal]:[]},
      'Trabalhos':workSites,
      'Postos':stations,
      get 'Radares'(){return radars.filter(r=>activeRadar(r,radarDay()))},
      'DETRAN e autoescola':[schoolDoor],
      'Conveniências':world.convenienceStores,
      'Pontos turísticos':[...pois.filter(p=>['lookout','camp','waterfall'].includes(p.kind)||p.name==='Ferrovia Abandonada'),interior.forestSite],
      'Casas e garagens':properties,
      'Cidades e vilas':pois.filter(p=>p.kind==='village'),
      'Restaurantes':world.workplaces.filter(p=>p.profession==='food'),
      'Oficinas':world.shops,
      'Fretes':world.depots,
      'Concessionárias':world.dealers,
      'Lava-jatos':world.washBays,
      'Comércio e serviços':world.townStops,
      'Fazendas':pois.filter(p=>p.kind==='farm'),
    },
    gps,
    person,
    () => (foot.riding ? ride.heading : foot.heading),
    syncGps,
    {
      deliveries:()=>deliveries.poses.flatMap(p=>{
        const w=career.state.carrier?.crew.find(w=>w.trip?.id===p.id);
        return w?[{name:candidates[w.who][0],color:p.rider.vest,x:p.x,z:p.z}]:[];
      }),
      known:site=>exploration.known(site),
      visible:site=>exploration.visible(site),
      home:site=>world.homes.some(h=>(h.entry===site||h.garage===site)&&ownsHome(career.state,h.index)),
      blocked:travelUnavailable,
      balance:()=>career.state.money,
      go(site,route){
        requireTravelDestination(exploration,site);
        const reason=travelUnavailable();
        if(reason)throw Error(reason);
        const dest=travelArrival(site,transportObstacles());
        transportTo(dest,s=>payTravel(s,route.metres));
        gps.mark(site);
        syncGps();
        notify('Viagem rápida · '+site.name+' · −'+cash(travelFare(route.metres)));
      },
    },
  );
  let resumeAfterMap = false;
  function openMap() {
    if (
      !started ||
      chart.dialog.open ||
      document.querySelector("dialog[open]") ||
      explorationPanel.isOpen
    )
      return;
    resumeAfterMap = playing;
    if (playing) {
      pause();
      sound.update(0, ride.gear, 0, true);
      el("panel").classList.add("hidden");
    }
    chart.open();
  }
  chart.dialog.onclose = () => {
    keys.clear();
    if(phone.dialog.open){resumeAfterMap=false;return}
    if (resumeAfterMap && !document.hidden) resume();
    else el("panel").classList.remove("hidden");
    resumeAfterMap = false;
  };
  const mapButton = document.createElement("button");
  mapButton.textContent = "Mapa (M)";
  mapButton.onclick = openMap;
  el("resume").after(mapButton);
  const phoneView=camera.camera.clone(false);
  const phone=mountPhone({
    stories:story.page,
    company:{active:()=>settings.vehicle,ready:cloudMenu.carrierReady,change:edit=>career.change(s=>{
      edit(s);
      if(garageBusy||fleetPlayers().find(p=>p.owner===garageOwner())?.list.some(v=>lent(s,v.id)))
        throw Error('Guarde a moto na garagem antes de emprestar.');
    }).then(prepareLoans)},
    capture:()=>story.capture({camera:phoneView,scene,player:person(),bike:bike.root,speed:ride.speed,
      parked:!foot.stored&&!ride.fallen&&!network.passengerOf&&!training.active}),
    identity:()=>{
      const profile=localProgress().read();
      return {id:profile.progressId,name:profile.data.nickname||'Piloto do Horizonte',photo:portrait(renderer,bike.riderRig)};
    },
    career:()=>career.state,
    pix:async request=>{
      if(!career.state.finance)career.changeNow(s=>{ledger(s)});
      const info=await cloudMenu.pix(request);
      if(info.delta)career.refreshBank();
      return info;
    },
    forecast:()=>{
      const solo=soloMode()||canRestAlone();
      const clock=solo?(career.state.finance?.time??initial(career.state).time)+needsSeconds*1000-startTime+dayMs:network.clock;
      return forecast(clock,person().y,solo?inspectWeather:undefined,
        solo&&inspectHour!==undefined?worldTimeAt(inspectHour+(career.state.sleepHours??0)):clock);
    },
    balance:()=>cash((career.state.finance?.bank??0)/100),
    position:person,
    work:()=>[
      ['Fretes',world.depots],['Mecânico',world.shops],
      ['Entrega de comida',world.workplaces.filter(w=>w.profession==='food')],
      ['Mototáxi',world.workplaces.filter(w=>w.profession==='taxi')],
      ['Carteiro',world.workplaces.filter(w=>w.profession==='mail')],
      ['Guia de turismo',world.workplaces.filter(w=>w.profession==='guide')],
    ],
    route:site=>{gps.mark(site);syncGps();notify('GPS · '+site.name)},
    bank:roadLife.bank,manage:roadLife.manage,market:roadLife.classifieds,
    map:()=>chart.open(),tow:showTow,
  });
  roadLife.bindDispatch(offer=>phone.open({...offer,timing:cloudMenu.carrierTiming(),send:async (who,timing)=>{
    await offer.send(who,timing);
    prepareDeliveries();
    phone.dialog.close();
  }}));
  let resumeAfterPhone=false;
  function togglePhone(){
    if(phone.dialog.open&&!document.querySelector('dialog[open]:not(.trail-phone)'))phone.dialog.close();
    else if(playing||!el('panel').classList.contains('hidden'))openPhone();
  }
  function openPhone(){
    if(!started||network.recovery||explorationPanel.isOpen||document.querySelector('dialog[open]'))return;
    resumeAfterPhone=playing;
    if(playing){pause();sound.update(0,ride.gear,0,true)}
    el('panel').classList.add('hidden');
    phone.open();
  }
  phone.dialog.onclose=()=>{
    if(roadLife.dialog.open)return;
    keys.clear();
    if(resumeAfterPhone&&!document.hidden&&!network.recovery)resume();
    else el('panel').classList.remove('hidden');
    resumeAfterPhone=false;
  };
  const phoneMenu=document.createElement('button');
  phoneMenu.textContent='Celular (N)';phoneMenu.onclick=()=>openPhone();
  mapButton.after(phoneMenu);
  const phoneButton=document.createElement('button');
  phoneButton.id='phone-open';phoneButton.className='icon';phoneButton.title='Celular (N)';
  phoneButton.setAttribute('aria-label','Abrir celular');
  phoneButton.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="5" y="2" width="14" height="20" rx="3"/><path d="M10 18h4M10 5h4"/></svg>';
  phoneButton.onclick=()=>openPhone();
  el('pause').before(phoneButton);
  window.addEventListener('keydown',e=>{
    if(e.code!=='KeyN'||e.repeat||e.ctrlKey||e.altKey||e.metaKey||
       (e.target instanceof HTMLElement&&e.target.closest('input,textarea,select,[contenteditable]')))return;
    togglePhone();
  });
  routeCanvas.tabIndex = 0;
  routeCanvas.setAttribute("role", "button");
  routeCanvas.title = "Abrir mapa (M)";
  routeCanvas.onclick = openMap;
  routeCanvas.onkeydown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      e.stopPropagation();
      openMap();
    }
  };
  window.addEventListener(
    "keydown",
    (e) => {
      if (chart.dialog.open && e.code === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        chart.dialog.close();
        return;
      }
      if (
        e.code !== "KeyM" ||
        e.repeat ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        (e.target instanceof HTMLElement &&
          e.target.closest('input,textarea,[contenteditable="true"]'))
      )
        return;
      if (
        !chart.dialog.open &&
        (!started ||
          explorationPanel.isOpen ||
          document.querySelector("dialog[open]"))
      )
        return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (chart.dialog.open) chart.dialog.close();
      else openMap();
    },
    true,
  );
  let mapHeading = NaN;
  function drawMap(heading: number) {
    mapHeading = heading;
    const c = routeContext,
      w = routeCanvas.width,
      h = routeCanvas.height;
    c.clearRect(0, 0, w, h);
    const here = person();
    const {point, radius} = minimapView(here.x, here.z, heading, w, h);
    const line = (
      points: readonly { x: number; z: number }[],
      color: string,
      width: number,
      dashed = false,
    ) => {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.setLineDash(dashed ? [3, 2] : []);
      c.beginPath();
      points.forEach((p, i) => {
        const [x, z] = point(p.x, p.z);
        if (i === 0) c.moveTo(x, z);
        else c.lineTo(x, z);
      });
      c.stroke();
    };
    for(const {basin,outline} of mapWater){
      if(Math.abs(basin.x-here.x)>radius+1.2*basin.rx||Math.abs(basin.z-here.z)>radius+1.2*basin.rz)continue;
      c.beginPath();outline.forEach((p,i)=>{const [x,z]=point(p.x,p.z);if(i)c.lineTo(x,z);else c.moveTo(x,z)});
      c.closePath();c.fillStyle='#478b96';c.fill();
    }
    line(river, "#78b8c7", 2);
    for (const route of chartRoutes){
      if(route.id===interior.forest.id&&!exploration.known(interior.forestSite))continue;
      const {min,max}=route.bounds;
      if(min.x>here.x+radius||max.x<here.x-radius||min.z>here.z+radius||max.z<here.z-radius)continue;
      line(
        route.points,
        route.roadClass==='trilha'?'#edba75':route.surface === "terra" ? "#bf915e" : "#d7dfc5",
        route.id === "main" ? 1.8 : 1.2,
        route.roadClass==='trilha',
      );
    }
    c.setLineDash([]);
    for(const r of radars){
      if(!exploration.known(r)||!activeRadar(r,radarDay())||Math.abs(r.x-here.x)>radius||Math.abs(r.z-here.z)>radius)continue;
      const [x,z]=point(r.x,r.z);
      c.beginPath();c.arc(x,z,3,0,Math.PI*2);c.fillStyle='#fff';c.fill();
      c.strokeStyle=r.mobile?'#ff941d':'#d83224';c.lineWidth=1.5;c.stroke();
    }
    if(!chart.filtered)for (const spot of caramelosMission.visibleSpots(
      settings.carameloMapMode === "easy",
    )) {
      if (!spot.discovered) continue;
      const [x, z] = point(spot.x, spot.z);
      c.fillStyle = spot.found ? "#a9d887" : "#d9a555";
      c.beginPath();
      c.arc(x, z, spot.found ? 4 : 3.5, 0, Math.PI * 2);
      c.fill();
      if (!spot.found) {
        c.strokeStyle = "#fff0c8";
        c.lineWidth = 1;
        c.stroke();
      }
    }
    if(!chart.filtered)for (const dealer of world.dealers) {
      if(!exploration.known(dealer))continue;
      const [x, z] = point(dealer.x, dealer.z);
      c.fillStyle = "#7fe4ea";
      c.beginPath();
      c.moveTo(x, z - 4);
      c.lineTo(x + 4, z);
      c.lineTo(x, z + 4);
      c.lineTo(x - 4, z);
      c.closePath();
      c.fill();
    }
    for (const s of chart.filtered??mapSites) {
      if(Math.abs(s.x-here.x)>radius||Math.abs(s.z-here.z)>radius)continue;
      if(!exploration.known(s)){
        if(exploration.visible(s)){
          const [x,z]=point(s.x,s.z);
          c.fillStyle='#dce7e4';
          c.beginPath();c.arc(x,z,2,0,2*Math.PI);c.fill();
        }
        continue;
      }
      if(!chart.filtered&&dealerSites.has(s))continue;
      if('limit' in s)continue;
      const [x, z] = point(s.x, s.z);
      c.fillStyle = "#f1cc82";
      c.fillRect(x - 3, z - 3, 6, 6);
    }
    if (gps.path) {
      const points = gps.path.points
        .slice(gps.index, gps.index + 1400)
        .filter((_, i) => i % 4 === 0);
      line(points, "#55dfff", 2.5);
    }
    const storyGoal=story.marker();
    if(storyGoal){
      const [mx,mz]=point(storyGoal.x,storyGoal.z);
      c.fillStyle='#ffbd59';c.strokeStyle='#45285e';c.lineWidth=2;
      c.beginPath();c.arc(mx,mz,5,0,Math.PI*2);c.fill();c.stroke();
    }
    const dest = gps.goal;
    if (dest) {
      const [mx, mz] = point(dest.x, dest.z);
      c.fillStyle = "#ffcb49";
      c.beginPath();
      c.arc(mx, mz, 5, 0, Math.PI * 2);
      c.fill();
    }
    if (!foot.riding) {
      const [bx, bz] = point(ride.x, ride.z);
      c.fillStyle = "#dfb85e";
      c.fillRect(bx - 2, bz - 2, 4, 4);
    }
    for(const event of roadEvents.notices){
      const [mx,mz]=point(event.x,event.z);
      c.fillStyle=event.kind==='accident'?'#ff6056':'#ffcc43';
      c.beginPath();c.moveTo(mx,mz-8);c.lineTo(mx+8,mz+6);c.lineTo(mx-8,mz+6);c.closePath();c.fill();
      c.fillStyle='#241805';c.fillRect(mx-1,mz-3,2,5);c.fillRect(mx-1,mz+3,2,2);
    }
    const x = w / 2, z = h / 2;
    c.fillStyle = "#fffdf0";
    c.strokeStyle = "#103029";
    c.lineWidth = 2;
    c.lineJoin = "round";
    c.beginPath();
    c.moveTo(x, z - 8);
    c.lineTo(x + 6, z + 6);
    c.lineTo(x, z + 3);
    c.lineTo(x - 6, z + 6);
    c.closePath();
    c.stroke();
    c.fill();
  }

  let forestDensity=0;
  let lastPresented=-Infinity,presentedFrames=0,lastShadow=-Infinity,lastPrograms=0;
  const shadowFocus=new T.Vector3(),frontView=new RenderView(),backView=new RenderView();
  const visibleToRider=(x:number,y:number,z:number,r:number)=>
    !!phone.lens||frontView.contains(x,y,z,r)||rearMirror.capturing&&backView.contains(x,y,z,r);
  traffic.inView=traffic.couriers.inView=visibleToRider;
  function frame(now: number) {
    performancePanel.begin();
    if (performancePanel.enabled) {
      renderer.info.autoReset = false;
      renderer.info.reset();
    }
    requestAnimationFrame(frame);
    const elapsed = Math.max(0, (now - last) / 1000),
      dt = Math.min(elapsed, 0.1);
    last = now;
    if (network.recovery){sound.grill(0);eyes.hide();return}
    const pad = controller.poll(
      settings.deadzone,
      settings.sensitivity,
      undefined,
      settings.postureButton,
    );
    // The map may cover the phone. Route input before suspending the world.
    if (chart.dialog.open) {
      eyes.hide();
      chart.pad(pad, dt);
      return;
    }
    const seated=camp.update();
    if(playing){
      if(seated)seatedSeconds+=dt;
      needsSeconds+=dt;
      if(career.state.carrier?.crew.some(w=>w.trip&&w.trip.due<=career.state.finance!.time+needsSeconds*1000)||needsSeconds>=20||((career.state.finance?.time??initial(career.state).time)%dayMs)+needsSeconds*1000>=dayMs)flushNeeds();
      // Moving a shared motorcycle would also teleport the other player.
      const shared=network.hasPassenger||network.passengerOf||network.connecting||friendBike||lentHere;
      const n=needs(career.state);
      eyes.update(dt,shared?0:sleepiness(n,needsSeconds,fatiguePaused),reducedMotion.matches,blackout,
        shared?0:deprivation(n,needsSeconds));
    }else eyes.hide();
    const worldStart = performancePanel.enabled ? performance.now() : 0;
    updateHomeAccess();
    checkParking(now);
    const avatar = person();
    if(started)motocross.update(now,avatar,playing&&!personal&&!foot.stored&&driving()&&!network.recovery);
    const presetFar=qualityPresets[settings.quality==='personalizado'?'medio':settings.quality].viewDistance;
    const far =
      Math.round(presetFar*(settings.adaptiveQuality?.65+.35*adaptiveResolution.scale:1));
    if (camera.camera.far !== far) {
      camera.camera.far = far;
      camera.camera.updateProjectionMatrix();
    }
    world.setViewDistance(far);
    rearMirror.setViewDistance(far);
    world.update(
      avatar.x,
      avatar.z,
      now,
      foot.riding ? ride.speed : 0,
      ride.heading,
    );
    const calendarTime=(career.state.finance?.time??initial(career.state).time)+needsSeconds*1000;
    police.update(avatar,radarDay(),now,stop.order?.id);
    const weatherTime=soloMode()||canRestAlone()?calendarTime-startTime+dayMs:network.clock;
    const coast = coastalBlend(avatar.x, avatar.z),
      day = dayCycle.update(
        inspectHour === undefined || network.active
          ? weatherTime
          : worldTimeAt(inspectHour+(career.state.sleepHours??0)),
        avatar.x,
        avatar.y,
        avatar.z,
        coast,
        far,
        weatherTime,
        network.active ? undefined : inspectWeather,
        reducedMotion.matches,
      );
    const weather=dayCycle.weather;
    world.updateLandscape(avatar.x,avatar.y,avatar.z,day.hour,now*.001,weather.windX,weather.windZ);
    puddleOrigin.value.set(avatar.x,avatar.z);
    ride.wetness=weather.wet;
    ride.windX=weather.windX;ride.windZ=weather.windZ;
    const fordContact=foot.riding&&!ride.airborne&&waterSurfaceAt(ride.x,ride.z)!==undefined;
    if(fordContact)lastSplash=now;
    bike.dirt.wet.value=bike.riderRig.clothingDirt.wet.value=Math.max(weather.wet,1-(now-lastSplash)/18000);
    const trafficLights=Math.max(day.night,weather.visibility);
    frontView.set(camera.camera);
    const reflect=settings.bikeMirrors&&foot.riding&&(playing||mirrorPreview);
    rearMirror.setPhysical(bike.reflectMirrors(reflect?rearMirror.texture:null));
    if(rearMirror.capturing){
      updateRearViewCamera(rearMirror.camera,ride);
      backView.set(rearMirror.camera);
    }
    renderer.toneMappingExposure = 0.95 + coast * 0.05 * day.daylight;
    if(network.session?.trafficEnabled){
      traffic.render(network.clock,camera.camera.position,trafficLights);
    }else if(playing && soloTrafficEnabled && !network.active && !network.connecting){
      if(!soloTraffic)startSoloTraffic();
      else{
        soloTraffic.update(dt,traffic,person(),ride,foot.riding,headlightOn && highBeam,roadEvents.notices,deliveries.poses);
        traffic.render(soloTraffic.clock,camera.camera.position,trafficLights);
      }
    }
    if(playing){
      if(career.state.carrier?.crew.some(w=>w.trip)){
        const hazards=obstacles.concat(ride.eventObstacles,police.hits,traffic.crashObstacles());
        if(!foot.stored)hazards.push({x:ride.x,z:ride.z,r:1.2,angle:ride.heading,halfX:.42,halfZ:1.05,
          moving:{floor:ride.y,roof:ride.y+1.7,vx:Math.sin(ride.heading)*ride.speed,vz:Math.cos(ride.heading)*ride.speed}});
        deliveries.update(career.state.carrier,calendarTime,Date.now(),hazards);
      }else deliveries.update(career.state.carrier,calendarTime);
      traffic.couriers.render(deliveries.poses,network.session?.id,network.clock,dt,trafficLights,camera.camera.position);
    }
    const brightness=ride.engine.dimPanel?.4:1;
    bike.headlight?.update(brightness, headlightOn&&!foot.stored&&activeBattery().batteryCharge>0, highBeam);
    updateSignLight(bike.headlight?.light,day.night);
    gearIndicator.parentElement!.style.opacity=ride.engine.dimPanel?'0.4':'';
    const fire=drawCamps(camp.list(),avatar,network.active?network.clock:Date.now());
    sound.grill(playing&&!document.hidden?fire.sizzle:0);
    world.updatePlaceLights(ride.x, ride.z, day.night,fire.light);
    if (performancePanel.enabled)
      performancePanel.worldMs = performance.now() - worldStart;
    if (beamPress === "pad" && (!pad.connected || !canUseBeam() || training.active || document.querySelector("dialog[open]")))
      cancelBeamPress();
    story.update(person(),playing?dt:0);
    if (!pad.interactHeld && washInput === "gamepad") washInput = undefined;
    if(story.ui.dialog.open){
      story.ui.pad(pad.next||pad.shiftDown,pad.previous||pad.shiftUp,pad.start,pad.pause);
      remoteRiders.render(now,dt,day.night,camera.camera.position,network.session?.id,bike,network.passengerOf,weather.wet);
      sendPlayerState();
      renderer.render(scene,camera.camera);
      return;
    }
    if(cloudMenu.dialog.open){
      cloudMenu.pad(pad.next||pad.shiftDown,pad.previous||pad.shiftUp,pad.start,pad.pause);
      renderer.render(scene,camera.camera);
      return;
    }
    if(!playing && pad.camera && !document.querySelector('dialog[open]') &&
       el('online').classList.contains('hidden') && el('credits').classList.contains('hidden') &&
       (!el('intro').classList.contains('hidden')||!el('panel').classList.contains('hidden'))){
      cloudMenu.open();
      return;
    }
    if (fuelDialog.open) {
      if (pad.pause || pad.push) fuelDialog.close();
      else if (pad.start) fuelDialog.querySelector("form")!.requestSubmit();
      else if (pad.previous || pad.next) {
        const {limit}=pumpEstimate();
        setPumpAmount(Math.min(limit,Math.max(1,pumpCents(amount.value)+(pad.next?100:-100))));
      }
      renderer.render(scene, camera.camera);
      return;
    }
    if (pad.phone) togglePhone();
    if (roadLife.dialog.open || towDialog.open || phone.dialog.open) {
      const activeDialog=towDialog.open?towDialog:roadLife.dialog.open?roadLife.dialog:phone.dialog;
      ignition.cancel();ride.engine.cancelStarter();
      sound.setStarting(false);
      const actions = Array.from(
        activeDialog.querySelectorAll<HTMLButtonElement>(
          "button:not(:disabled)",
        ),
      );
      const focus = actions.indexOf(
        document.activeElement as HTMLButtonElement,
      );
      if (pad.pause) {
        if(activeDialog===phone.dialog)phone.back();else activeDialog.close();
      }
      else if (pad.next || pad.shiftDown)
        actions[(focus + 1) % actions.length]?.focus();
      else if (pad.previous || pad.shiftUp)
        actions[(focus - 1 + actions.length) % actions.length]?.focus();
      else if (pad.start) actions[focus]?.click();
      const lens=phone.lens;
      if(lens){
        lens.update(phoneView,camera.camera,dt);
        const rays=rideEffects.visibleShafts(phoneView,sun,
          dayCycle.sunlight*shaftAmount(day.elevation,forestDensity,weather.clouds,weather.mist));
        const exposure=rideEffects.renderScene(renderer,scene,phoneView,0,now,rays);
        rideEffects.render(renderer,phoneView,sun,null,exposure,rays,settings.quality);
        phone.frame(renderer.domElement);
      }else renderer.render(scene, camera.camera);
      return;
    }
    // Generic gamepad menu navigation: D-pad moves focus in any open dialog
    // or menu overlay, A confirms, B goes back, left/right adjusts fields.
    const menuDialog=document.querySelector<HTMLDialogElement>('dialog[open]');
    const menuOverlay=!playing?['panel','intro','online','credits'].map(id=>el(id)).find(node=>!node.classList.contains('hidden')):undefined;
    const menuRoot=menuDialog??menuOverlay;
    if(menuRoot){
      const items=Array.from(menuRoot.querySelectorAll<HTMLElement>('button:not(:disabled),select,input:not([type=hidden]),summary')).filter(node=>node.getClientRects().length>0);
      const focus=items.indexOf(document.activeElement as HTMLElement);
      const active=items[focus] as HTMLSelectElement|HTMLInputElement|undefined;
      const adjust=(dir:number)=>{
        if(active instanceof HTMLSelectElement){active.selectedIndex=Math.max(0,Math.min(active.options.length-1,active.selectedIndex+dir));active.dispatchEvent(new Event('change',{bubbles:true}));return true}
        if(active instanceof HTMLInputElement&&active.type==='range'){active.value=String(Number(active.value)+dir*(Number(active.step)||1));active.dispatchEvent(new Event('input',{bubbles:true}));return true}
        if(active instanceof HTMLInputElement&&active.type==='checkbox'){active.checked=!active.checked;active.dispatchEvent(new Event('change',{bubbles:true}));return true}
        return false;
      };
      // Spatial navigation: down goes to the nearest item below, not the
      // next one in document order (tabs and swatch rows included).
      const move=(dx:number,dy:number)=>{
        if(focus<0){items[0]?.focus();return}
        const from=items[focus].getBoundingClientRect(),cx=from.left+from.width/2,cy=from.top+from.height/2;
        let best:HTMLElement|undefined,bestScore=Infinity;
        for(const node of items){
          if(node===items[focus])continue;
          const r=node.getBoundingClientRect(),x=r.left+r.width/2-cx,y=r.top+r.height/2-cy;
          const primary=x*dx+y*dy;if(primary<=4)continue;
          const lateral=Math.abs(x*dy-y*dx),score=primary+lateral*2.2;
          if(score<bestScore){bestScore=score;best=node}
        }
        (best??items[focus]).focus();
      };
      if(pad.pause){if(menuDialog)menuDialog.close();else resume()}
      else if(pad.push){
        const back=items.find(node=>/^(Voltar|Fechar|Cancelar)/.test(node.textContent?.trim()??''));
        if(menuDialog)menuDialog.close();else if(back)back.click();else resume();
      }
      else if(pad.next){if(!adjust(1))move(1,0)}
      else if(pad.previous){if(!adjust(-1))move(-1,0)}
      else if(pad.shiftDown)move(0,1);
      else if(pad.shiftUp)move(0,-1);
      else if(pad.start){if(active instanceof HTMLSelectElement||active instanceof HTMLInputElement)adjust(1);else items[focus]?.click()}
      else if(focus<0&&(pad.next||pad.previous||pad.shiftDown||pad.shiftUp))items[0]?.focus();
      if(el("intro").classList.contains("hidden"))renderer.render(scene,camera.camera);
      return;
    }
    if (pad.start && playing && !explorationPanel.isOpen) {
      interact("gamepad");
      if (!playing || document.querySelector("dialog[open]")) return;
    }
    if (pad.disconnected && playing) {
      pause();
      notify("Controle desconectado. Passeio pausado.");
    }
    if (playing && pad.previous) training.active?training.signal(1):changeMount();
    if (playing && pad.next) {
      if (training.active) training.signal(-1);
      else if (foot.riding) startBeamPress("pad");
      else changePush();
    }
    if (!pad.rightHeld) releaseBeamPress("pad");
    const explorationBlocking = explorationPanel.isOpen;
    if (explorationBlocking && (pad.pause || pad.start))
      explorationPanel.close();
    else if (pad.pause) {
      if (playing) pause();
      else resume();
    }
    if (pad.start && !playing && !explorationBlocking) resume();
    if (canShift()) {
      if (pad.shiftUp) {
        deactivateCruise();
        ride.engine.requestShift(
          1,
          ride.speed,
          ride.spec,
          ride.topSpeed,
        );
      }
      if (pad.shiftDown) {
        deactivateCruise();
        ride.engine.requestShift(
          -1,
          ride.speed,
          ride.spec,
          ride.topSpeed,
        );
      }
    }
    if (pad.posture) togglePosture();
    if (pad.camera && playing) toggleCamera();
    padHorn = pad.horn;
    updateHorn();
    let handLevers:HandLevers|undefined;
    if (playing) {
      accumulator += dt;
      const manualThrottle = Math.max(
        keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0,
        pad.throttle,
        touchInputs.throttle ? 1 : 0,
      );
      throttle = manualThrottle;
      const brakeRequest = Math.max(
          keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0,
          pad.brake,
          touchInputs.brake ? 1 : 0,
        ),
        keyboardTurn =
          (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0) -
          (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0),
        touchTurn = touchSteering(touchInputs.left, touchInputs.right),
        turn = keyboardTurn || pad.turn || touchTurn,
        push =
          foot.riding &&
          ride.fuel.get(ride.spec.id) > 0 &&
          (keys.has("KeyQ") || pad.push || touchInputs.push),
        brake = push&&!bike.pickup ? 0 : brakeRequest,
        manualBodyInput =
          (keys.has("KeyI") || touchInputs.forward ? 1 : 0) -
            (keys.has("KeyK") || touchInputs.back ? 1 : 0) || pad.body,
        // Partial forward travel must not tuck the rider before the first toggle.
        postureInput = manualPosture(settings.aeroPostureMode,manualBodyInput),
        requestedBodyInput = settings.autoTuck
          ? automaticTuckInput(postureInput, ride.speed, ride.topSpeed)
          : postureInput;
      const postureControl = aeroPosture.update(
        settings.aeroPostureMode,
        manualBodyInput,
        requestedBodyInput,
        Math.abs(ride.speed) * 3.6 <= 20,
        foot.riding && !ride.fallen && !ride.posture.standing,
      );
      let bodyInput = postureControl.bodyInput;
      if (cruise.active) {
        cruise.observeManualThrottle(manualThrottle > 0);
        if (brake > 0 || push) deactivateCruise();
        if (
          !foot.riding ||
          ride.fallen ||
          ride.crash ||
          ride.gear === 0 ||
          !ride.engine.running ||
          ride.fuel.get(ride.spec.id) <= 0
        ) deactivateCruise();
        throttle = cruise.active
          ? cruise.update(Math.abs(ride.speed)*3.6, dt)
          : 0;
      }

      const station = stations.find(
        (s) => Math.hypot(ride.x - s.x, ride.z - s.z) < 12,
      );
      const atWash = !foot.stored && world.washBays.some((b) => inWashBay(b, ride.x, ride.z));
      const pump = pumpInReach();
      serviceButton.classList.toggle("hidden", !pump && !atWash);
      if (serviceButton.textContent !== (atWash ? "Lavar" : "⛽")) {
        serviceButton.textContent = atWash ? "Lavar" : "⛽";
        serviceButton.setAttribute(
          "aria-label",
          atWash ? "Lavar moto" : "Abastecer",
        );
      }
      if (!pump && !atWash) touchInputs.refuel = false;
      if (pump && touchInputs.refuel && !touchServiceHeld) openPump();
      touchServiceHeld = touchInputs.refuel;
      const service =
        foot.mode === "WALKING" &&
        Math.abs(ride.speed) < 0.5 &&
        !ride.fallen &&
        throttle === 0 &&
        !push &&
        (touchInputs.refuel || (washInput === "keyboard" && keys.has("KeyF")) || (washInput === "gamepad" && pad.interactHeld));
      refueling = fuelDialog.open;
      washing = service && !!washInReach() && bike.dirt.value>0;
      if(!washing)washPass.reset();
      // Mount paths are checked once on input. Only walking and pushing consume hits.
      let footHits:typeof obstacles|undefined;
      const walkingPace=foot.mode==='WALKING'&&tired(career.state.needs,fatiguePaused)?.7:1;
      const walkingForward =
        Math.max(throttle, Math.max(0, pad.body)) -
        Math.max(brakeRequest, Math.max(0, -pad.body));
      const bed=bike.pickup&&(network.active?network.parking.find(p=>p.owner===garageOwner())?.bed:soloBed);
      ride.cargoLoad = personal?0:carriedKg(career.state.job, settings.vehicle)+(bed?.reduce((kg,b)=>kg+(getVehicle(b.id).mass??130),0)??0);
      const goal = destination(career.state);
      const protectedSites = goal ? [goal] : [];
      if (npc.site) protectedSites.push(npc.site);
      roadEvents.update(
        dt,
        person(),
        ride.heading,
        obstacles,
        protectedSites,
        remoteRiders.peers.values(),
        network.connected || network.active ? (e) => network.proposeRoad(e) : undefined,
        (x,z,range) => traffic.hasCarNear(x,z,range),
        weather.rain,network.clock,
      );
      ride.softGround = roadEvents.onSand(ride);
      const locked=assistanceLocked();
      assistMotion={forward:walkingForward>.15,move:Math.abs(walkingForward)>.15||Math.abs(turn)>.15||
        keys.has('KeyB')||keys.has('KeyU')||pad.starter||touchInputs.starter};
      if(locked&&assistMotion.move)cancelPhysicalAssistance();
      const stopped = refueling || washing || locked,
        before = ride.distance,schoolFrame=!!personal;
      let washSeconds = 0;
      const rearBrakeHeld =
        foot.riding &&
        !explorationBlocking &&
        (keys.has("Space") || pad.drift || touchInputs.drift);
      if (!rearBrakeHeld) rearBrakeTuckContext = false;
      else if (
        postureControl.tucked &&
        (brake > 0 || Math.abs(ride.speed) * 3.6 <= 20)
      )
        rearBrakeTuckContext = true;
      const kick=!personal&&hasPedal(ride.spec.id)&&keys.has('KeyU')&&!ride.engine.running;
      const held = keys.has("KeyB") || pad.starter || touchInputs.starter;
      const clutch =
        keys.has("ShiftLeft") || keys.has("ShiftRight") || touchInputs.clutch ? 1 : pad.clutch;
      if (foot.riding && !ride.fallen && !stopped && !explorationBlocking) {
        const safe = safeToStart(
          ride.spec.id,
          ride.gear,
          settings.transmission === "automatic",
          clutch,
        );
        if(pad.disconnected)ignition.cancel();
        const action=ignition.update(dt,held,ride.engine.running);
        if(action.changed){
          if(!ignition.inserted)ride.engine.stop();
          notify(ignition.inserted?"Chave colocada · segure para dar partida":"Chave retirada");
        }
        if(action.missing)notify("Toque uma vez para colocar a chave");
        const message = ride.engine.starter(
          ride.engine.ignition === "starting" ? elapsed : 0,
          action.crank||kick,
          ride.spec,
          ride.equipment.motor,
          ride.fuel.get(ride.spec.id),
          safe,Math.random,ride.equipment.maintenance?.plugWear??0,
          personal?undefined:activeBattery(),kick,
        );
        if(ride.engine.pedal)ignition.press=0;
        if(message&&message!=='Dando partida…')notify(message);
        const draw=ride.engine.takeDraw();
        if(draw)adjustBattery(-draw);
        if(message==='Bateria descarregada')sound.ignitionSound('relay');
        if(message==='Dando partida…'&&ride.engine.pedal)sound.ignitionSound('kick');
      } else {ignition.cancel(held);ride.engine.cancelStarter(held||kick)}
      const localBike=!personal;
      const pushReady=foot.mode==='PUSHING'&&pushGears()&&!stopped;
      const holdingClutch=clutch>.8||touchInputs.push;
      const boost=pushReady&&holdingClutch&&ride.engine.prepareBumpStart(ride.spec,settings.transmission==='automatic');
      const pushing=pushReady&&ride.gear===2;
      const sharedPush=network.assistance?.phase==='active'&&network.assistance.kind==='push'?network.assistance:undefined;
      if(pushing&&pushClutch&&!boost&&pushEffort>0){
        const ok=ride.engine.bumpStart(ride.spec,ride.speed,ride.equipment.motor,ride.fuel.get(ride.spec.id),ride.equipment.maintenance?.plugWear??0);
        if(ok){sound.ignitionSound('bump');notify('Pegou no tranco!')}
        else if(!ride.intakeSubmerged){
          if(pushEffort>=.5)failedBump=settings.vehicle;
          notify(ride.speed*3.6<bumpSpeed(ride.spec.id)?'Alcance '+bumpSpeed(ride.spec.id)+' km/h antes de soltar a embreagem.':'Motor não pegou. Tente novamente.');
        }
      }
      pushClutch=boost;
      if(!boost)pushEffort=0;
      if(ride.engine.running||failedBump!==settings.vehicle)failedBump=undefined;
      let usage=localBike?plugUsage.get(settings.vehicle):undefined;
      if(localBike&&ride.engine.running&&!usage?.running){
        usage??=new PlugUsage();
        usage.start(performance.now());plugUsage.set(settings.vehicle,usage);
      }
      if(usage?.running&&!ride.engine.running)finishPlugTrip(settings.vehicle);
      const physicsStart = performancePanel.enabled ? performance.now() : 0;
      if (!world.ready) accumulator = 0;
      const roadHits=police.hits.length?obstacles.concat(police.hits):obstacles;
      const rideObstacles=ride.fallen && (soloTraffic||network.session?.trafficEnabled)
        ? roadHits.concat(traffic.crashObstacles()) : roadHits;
      while (accumulator >= 1 / 60 && world.ready) {
        if (washing) washSeconds += 1 / 60;
        const previousMetres = ride.distance;
        if (!foot.riding && !network.passengerOf) {
          ride.engine.pushShiftTick(1/60);
          if(boost&&walkingForward>0)pushEffort+=1/60;
          const previousPhase=foot.phase;
          const help=sharedPush?.requester?remoteRiders.peers.get(sharedPush.peer)?.frames.at(-1)?.state:undefined;
          const hits=foot.mode==='WALKING'||foot.mode==='PUSHING'?(footHits??=nearbyObstacles(sharedPush?.requester?sharedPush.peer:undefined)):[];
          if(!leavingCabin()&&!seated&&(!help||!foot.assistPush(1/60,help,help.walker?.side===1?-1:1,!stopped&&walkingForward>.15,hits)))foot.step(
            1 / 60,
            ride,
            stopped ? 0 : walkingForward*walkingPace,
            stopped ? 0 : turn*walkingPace,
            hits,
            camera.orbit,
            camera.firstPerson,boost,boost&&!!sharedPush&&!sharedPush.requester&&!!sharedPush.power,
          );
          if(playing&&!document.hidden&&footLanded(previousPhase,foot.phase))sound.playStep();
        }
        if (foot.riding || ride.fallen) {
          const from={x:ride.x,z:ride.z};
          ride.step(
            1 / 60,
            stopped ? 0 : throttle,
            stopped ? 1 : brake,
            turn,
            rideObstacles,
            push,
            stopped ? 0 : bodyInput,
            settings.transmission === "automatic",
            stopped,
            clutch,
            rearBrakeHeld,
            settings.combinedBrakes,
            rearBrakeTuckContext,
          );
          if(!personal)checkSpeed(from,now);
          if (ride.fallen) {
            aeroPosture.cancel();
            rearBrakeTuckContext = false;
          }
        } else ride.parkedIdle(1 / 60);
        if(training.active){
          training.step(ride,foot.riding&&!ride.fallen&&!network.passengerOf&&!network.hasPassenger,brakeRequest>.2);
          accumulator-=1/60;
          if(!training.active)break;
          continue;
        }
        inspectTraffic(now);
        const metres = ride.distance - previousMetres;
        if(localBike&&!foot.stored){
          const rate=batteryRate(ride.engine.running,metres,headlightOn,highBeam);
          if(!locked)adjustBattery(rate/3600,Math.max(0,metres)/1000);
        }
        if(usage?.running){
          usage.travel(metres,ride.engine.rpm>ride.spec.redlineRpm*.78);
          if(!ride.engine.running)finishPlugTrip(settings.vehicle);
        }
        if (!personal && (
          metres > 0 ||
          (localBike&&ride.engine.running&&!ride.fallen&&ride.engine.rpm<=ride.spec.idleRpm*1.25) ||
          (foot.riding &&
            !ride.fallen &&
            ride.engine.running &&
            ride.engineThrottle > 0.5 &&
            ride.engine.rpm > ride.spec.redlineRpm * 0.78)
        )) {
          const worn=pendingFor(settings.vehicle);
          const soil = ride.rearContact.surface;
          accumulateWear(worn, ride, metres, soil, ride.engineThrottle, 1 / 60);
        }
        accumulator -= 1 / 60;
      }
      if (performancePanel.enabled)
        performancePanel.physicsMs = performance.now() - physicsStart;
      const exposure=schoolFrame||foot.stored||washing?0:rain.exposure(ride.x,ride.z,weather.rain);
      if (exposure) {
        bike.dirt.value=rainRinse(bike.dirt.value,exposure,dt);
        dirtLevels[settings.vehicle]=bike.dirt.value;
      }
      if (!schoolFrame&&(ride.distance > before || washSeconds)) {
        const layer=roadGrime(ride.sampleContact(ride.x,ride.z),fordContact?1:weather.wet,ride.distance-before);
        const clothes=bike.riderRig.clothingDirt;
        washPass.update(bike.dirt,clothes,layer,washSeconds);
        dirtLevels[settings.vehicle]=bike.dirt.value;
        if(washing&&bike.dirt.value===0){
          saveDirt(dirtLevels,clothes.value);
          notify("Lavagem concluída · moto limpa!");
        }
      }
      if(foot.riding&&!ride.fallen&&!stopped&&!push&&!explorationBlocking){
        handLevers={clutchLever:Math.max(clutch,ride.engine.assistedLever),frontBrake:brake};
      }
      wheelieDebugTimer += dt;
      if (wheelieDebugTimer >= 0.25) {
        wheelieDebugTimer = 0;
        if (wheelieDebugEnabled)
          console.debug("Wheelie diagnostics", ride.wheelieDebug);
        if (handlingDebug)
          console.debug("Dinâmica", {
            oscilacao: {
              angulo: ride.instability.angle,
              velocidadeAngular: ride.instability.velocity,
              hz: ride.instability.frequency,
              amortecimento: ride.instability.damping,
              impulso: ride.instability.disturbance,
              carga: ride.instability.frontLoad,
              contato: ride.instability.grounded,
              efeitoFisico: ride.instability.physicalAngle,
              estado: ride.instability.state,
              amortecedor: ride.equipment.prep?.damper ?? "original",
            },
            modo: "simcade",
            kmh: ride.speed * 3.6,
            entrada: turn,
            direcao: ride.steer,
            inclinacao: ride.lean,
            alvo: ride.handling.target,
            velocidadeAngular: ride.handling.rate,
            assistencia: ride.handling.assist,
            frontContact: {
              ...ride.frontContact,
              state: ride.frontContact.state,
            },
            rearContact: { ...ride.rearContact, state: ride.rearContact.state },
            stabilityAssist: ride.slideAssist,
            riderPosture: ride.posture.standing ? "STANDING" : "SEATED",
            standingBlend: ride.posture.stand,
            riderLean: bike.riderRig.lean,
            bikeLean: ride.lean,
            lateralAcceleration: ride.posture.lateralAcceleration,
            brakingPose: Math.max(0, -ride.posture.brace),
            accelerationPose: Math.max(0, ride.posture.brace),
            terrainAbsorption: ride.posture.absorption,
            footTargets: bike.riderRig.limbs.map((l) =>
              l.foot.position.toArray(),
            ),
            rpm: ride.engine.rpm,
            gear: ride.gear,
            throttle: ride.engineThrottle,
            brake: ride.brakeInput,
            clutch: ride.engine.clutch,
            longitudinalAcceleration: ride.suspension.acceleration,
            frontLoad: ride.suspension.front.normalLoad,
            rearLoad: ride.suspension.rear.normalLoad,
            weightTransfer: ride.suspension.transfer,
            frontCompression: ride.suspension.front.travel,
            rearCompression: ride.suspension.rear.travel,
            engineBrakeTorque: ride.engine.engineBrakeTorque,
            engineBrakeStrength: ride.engine.engineBrakeStrength,
          });
      }
      const position=person();
      const knewBridge=exploration.known(interior.forestSite);
      if(exploration.visit(position.x,position.z)){
        if(!knewBridge&&exploration.known(interior.forestSite))notify('Local descoberto · '+interior.forestSite.name);
        explorationPanel.update();
        void checkExplorationReward();
        sound.playDiscovery();
      }
      for (const spot of caramelosMission.discoverNear(
        person().x,
        person().z,
        settings.carameloDiscoveryRadius,
      )) {
        notify(`Perto de ${spot.hint}. Aproxime-se para encontrar o caramelo.`);
        const marker = worldCaramelos.get(spot.id)?.marker;
        if (marker) marker.visible = true;
      }
      const nearby = caramelosMission.nearbySpot(person().x, person().z, 5);
      nearbyCaramelo = nearby?.id;
      missionInteraction.classList.toggle("hidden", !nearby);
      if (nearby)
        missionInteraction.textContent = `Encontrar ${nearby.label} · F / A / ✕`;
      const touchCollect = touchControls.querySelector<HTMLButtonElement>(
        '[data-touch-action="collect"]',
      );
      touchCollect?.classList.toggle("hidden", !nearby);
      if (ride.fallen && !fallEventHandled) {
        fallEventHandled = true;
        if (career.state.job)
          career.changeNow((state) => recordJobFall(state));
        sound.playCrash();
        const cause = ride.crash?.kind === "nose-dive"
          ? "Você caiu ao pousar com a frente muito baixa."
          : "Você caiu.";
        notify(cause + " Ao levantar, aproxime-se da moto e use V para erguê-la. R recupera na estrada.");
      } else if (!ride.fallen) fallEventHandled = false;
      camera.orbit -= pad.lookX * dt * 2;
      camera.lookVertical(pad.lookY * dt * 1.4);
      camera.recenter(dt, dragging || !!pad.lookX || !!pad.lookY, foot.riding || !!network.passengerOf);
    }
    if (!ride.fallen) {
      bike.root.position.set(ride.x, ride.visualY, ride.z);
      bike.root.rotation.y = ride.heading;
    }
    bike.rider.visible = true;
    const taxi=career.state.job?.profession==='taxi'&&!network.hasPassenger&&!network.passengerOf;
    if(taxi&&!taxiPassenger){
      taxiPassenger=createRider(new T.Group(),1.48,1.02,0x377b70);
      taxiPassenger.setFullFace(true);
      scene.add(taxiPassenger.root);
    }
    if(taxi&&taxiPassenger&&!taxiPassengerActive){
      // A new passenger each ride: random sex, outfit, helmet and skin tone.
      // Edge-triggered on the ride starting; the job object is recreated often.
      const pick=<T,>(list:readonly T[])=>list[Math.floor(Math.random()*list.length)];
      const female=Math.random()<.5;
      const outfit=pick((Object.keys(outfits) as (keyof typeof outfits)[]).filter(id=>id!=='couro'));
      const helmet=pick(Object.values(helmets));
      taxiPassenger.setFemale(female);
      taxiPassenger.setOutfit({top:outfit,pants:outfit,shoes:outfit,hair:female&&Math.random()<.5?'loose':undefined},
        {...outfits[outfit],shell:helmet.shell,decal:helmet.decal},Math.floor(Math.random()*4));
    }
    taxiPassengerActive=taxi;
    if(taxiPassenger){
      taxiPassenger.root.visible=taxi&&!ride.fallen;
      if(taxiPassenger.root.visible)taxiPassenger.onPassenger(bike.passengerSeat,false,bike.riderRig.torso.rotation.x);
    }
    const petOnBike=!personal&&!taxi&&career.state.pet && caramelosMission.petUnlocked && !ride.fallen &&
      !network.hasPassenger && !network.passengerOf;
    bike.touring.occupy(petOnBike||taxi||network.hasPassenger);
    bike.pet.setUnlocked(petOnBike);
    if (petOnBike)
      bike.pet.update(ride.bodyLean, ride.brakeInput, dt);
    for (const [id, dog] of worldCaramelos) {
      dog.pet.update(0, 0, dt);
      dog.marker.visible =
        !caramelosMission.hasSpot(id) &&
        (settings.carameloMapMode === "easy" ||
          caramelosMission.isDiscovered(id));
      dog.marker.position.y = 1 + Math.sin(now * 0.003 + id.length) * 0.07;
    }
    bike.setSteering(
      ride.handlebarAngle +
        ride.instability.visualAngle,
    );
    if (!ride.fallen || (!crashView.active && !foot.riding))
      bike.riderRig.update(
        ride.speed,
        ride.steer,
        dt,
        camera.firstPerson,
        ride.bodyLean,
        playing &&
          !refueling &&
          !ride.pushing &&
          ride.fuel.get(ride.spec.id) > 0 &&
          !ride.fallen
          ? ride.engineThrottle
          : 0,
        false,
        ride.wheelie,
        ride.lean,
        ride.burnoutSpeed > 0,
        foot.riding ? ride.posture : undefined,
        ride.wheelieLaunch,
        ride.airborne,
        ride.verticalVelocity,
        ride.landingImpact,ride.engine.kickStroke,
        foot.riding && !ride.pushing ? ride.gear : undefined,
        playing && !refueling ? ride.brakeInput : 0,
        handLevers,ignition,
      );
    bike.instruments(ignition.inserted&&!foot.stored&&activeBattery().batteryCharge>0?brightness:0,
      ride.speed,ride.engine.indicatedRpm,ride.gear,beamIndicator(ride.spec.id,headlightOn,highBeam),
      (career.state.garage[ride.spec.id]?.km??0)+(pendingWear.get(ride.spec.id)?.km??0),
      ride.fuel.ratio(ride.spec.id)<RESERVE_RATIO,ride.fuel.ratio(ride.spec.id),day.hour,today(career.state),headlightOn);
    bike.brakeLight.update(playing && !refueling ? ride.brakeInput : 0, dt);
    if (!ride.fallen)
      applyBikePose(
        bike,
        ride.visualPitch,
        ride.visualLean,
        ride.wheelie,
        bike.riderRig.restPose,
        ride.suspension.front.travel,
        ride.suspension.rear.travel,
        ride.spec.wheelbase,
        ride.fallen,
        foot.riding ? 0 : foot.side * foot.hold,
        foot.riding ? 0 : foot.blend,
      );
    if (playing && !ride.fallen)
      bike.roll(
        ride.frontWheelSpeed * dt,
        false,
        (bike.pickup?ride.rearWheelSpeed:ride.burnoutSpeed || ride.rearWheelSpeed) * dt,
      );
    // Pose updates deploy the stand, so apply storage visibility last.
    if(bike.pickup)showBed(bike,network.active?network.parking.find(p=>p.owner===garageOwner())?.bed:soloBed);
    hideVehicle(bike,foot.stored||network.inBed);
    crashView.update(bike, ride, scene, foot, playing ? dt : 0);
    if(lifting){
      if(!ride.fallen||ride.crash!==lifting.crash||!foot.near(ride))lifting=undefined;
      else if(playing){
        lifting.elapsed+=dt;
        const progress=Math.min(1,lifting.elapsed/lifting.duration);
        bike.body.quaternion.slerp(lifting.upright,progress);
        if(progress>=1){lifting=undefined;crashView.reset();ride.liftHere()}
      }
    }
    const spin=wheelSpin(ride.speed,bike.pickup?ride.frontWheelSpeed:ride.rearWheelSpeed);
    const frontSpin=bike.pickup&&!ride.drift.active;
    const hubs=bike.pickup?.tyres;
    const source=hubs?(ride.drift.active?hubs.rear:spin>1?hubs.front:hubs.all):bike.wheels[0];
    const tyre=frontSpin?ride.frontContact:ride.rearContact;
    const contact = tyre.surface;
    const effects=ride.equipment.maintenance&&oilEffects(ride.spec.id,ride.equipment.maintenance);
    showOil(ride,effects,!foot.stored&&!ride.fallen,playing?dt:0);
    bike.touring.oilLight(!!effects&&ride.engine.running&&oilLamp(effects,ride.lean,ride.pitch,performance.now()/1000));
    sound.plugWear=ride.equipment.maintenance?.plugWear??0;
    sound.plugMiss=ride.plugMiss;
    sound.oilLow=!!effects?.low;
    sound.oilRoughness=effects?.rough??0;
    const rearWet=stream.update(ride,playing?dt:0,foot.riding&&!ride.fallen);
    tireParticles.update(
      tyre.puddle>.22?'spray':contact,
      ride.burnoutSpeed || (spin>1?Math.max(spin,ride.speed):ride.speed),
      source,
      ride.heading,
      dt,
      ride.drift.active || ride.burnoutSpeed > 0 || spin>1,
      tyre.slipRatio,
      ride.suspension.acceleration,
      Math.hypot(
        camera.camera.position.x - ride.x,
        camera.camera.position.z - ride.z,
      ),
      playing && foot.riding && !ride.fallen && (frontSpin?ride.frontWheelGrounded:ride.rearWheelGrounded) && !rearWet,
      weather.wet,
    );
    remoteRiders.render(now,dt,day.night,camera.camera.position,network.session?.id,bike,network.passengerOf,weather.wet);
    refreshBikeCamera();
    const driverId=network.passengerOf??cabinPassenger.driver;
    const driverPeer=driverId?remoteRiders.peers.get(driverId):undefined;
    const cabin=cabinPassenger.pose(dt,bike.riderRig,network.passengerOf,driverPeer?.connected?driverPeer.bike:undefined,
      foot.mode==='WALKING'?foot:undefined,camera.firstPerson);
    const passengerHost=network.passengerOf||cabin?driverPeer:undefined;
    if(passengerHost){
      const host=passengerHost.bike;
      if(!cabin)bike.riderRig.onPassenger(host.passengerSeat,camera.firstPerson,host.riderRig.torso.rotation.x);
      if(network.passengerOf){
        host.passengerSeat.getWorldPosition(passengerPosition);
        foot.x=passengerPosition.x;foot.y=host.root.position.y;foot.z=passengerPosition.z;
        foot.heading=host.root.rotation.y;
      }
      bike.rider.getWorldPosition(passengerPosition);
      camera.followWalker(passengerPosition.x,host.root.position.y,passengerPosition.z,host.root.rotation.y,dt,bike.riderRig.head);
    } else if (crashView.active) {
      const p = ride.crash!.rider!.position;
      camera.followWalker(
        p.x,
        p.y - 0.8,
        p.z,
        ride.heading,
        dt,
        bike.riderRig.head,
      );
    } else if (foot.riding)
      camera.update(
        ride,
        dt,
        ride.spec.eyeHeight,
        bike.body,
        bike.riderRig.neckPivot,
      );
    else {
      bike.riderRig.onFoot(
        foot.x,
        foot.y,
        foot.z,
        washing?Math.atan2(ride.x-foot.x,ride.z-foot.z):foot.heading,
        foot.blend,
        foot.side,
        foot.phase,
        foot.stride,
        foot.hold,
        ground,
        washing,
        seated,
      );
      const center=seated&&!camera.firstPerson?camp.near():undefined;
      camera.followWalker(
        center?.x??foot.x,
        center?center.y-.28:foot.y,
        center?.z??foot.z,
        center?0:seated?foot.heading:ride.heading,
        dt,
        bike.riderRig.head,
        center ? .32 : foot.blend,
      );
    }

    // Walking or strafing can turn the body independently of the orbit base.
    const walkingOffset=foot.riding||passengerHost?0:ride.heading-foot.heading;
    bike.riderRig.followCamera(dt,camera.orbit+walkingOffset,camera.pitch,
      !camera.firstPerson&&!crashView.active&&!ride.fallen&&!washing&&
      (foot.riding||!!passengerHost||foot.mode==='WALKING'||foot.mode==='PUSHING'));
    if(!camera.firstPerson&&!crashView.active){
      for(const home of world.homes)home.cameraLimit(camera.camera,camera.look);
    }
    if (rigMarkers) {
      const rig = bike.riderRig;
      for (let i = 0; i < rigMarkers.length; i++) {
        const marker = rigMarkers[i];
        marker.visible = foot.riding;
        if (i === 5) {
          marker.position.set(0, 0.86, -0.21 - 0.15);
          rig.root.localToWorld(marker.position);
        } else
          (i < 2
            ? rig.limbs[i].hand
            : i < 4
              ? rig.limbs[i - 2].foot
              : rig.hips
          ).getWorldPosition(marker.position);
      }
    }
    sound.setStarting(
      playing &&
        foot.riding &&
        !ride.fallen &&
        ride.engine.ignition === "starting"&&!ride.engine.pedal,ride.engine.starterRate,playing&&foot.riding&&!ride.fallen&&ride.engine.running,
    );
    camera.camera.updateMatrixWorld();
    const right = camera.camera.matrixWorld.elements;
    sound.positionEngine(
      foot.riding ? 0 : ride.x - foot.x,
      foot.riding ? 0 : ride.y - foot.y,
      foot.riding ? 0 : ride.z - foot.z,
      right[0],
      right[2],
    );
    sound.update(
      ride.speed,
      ride.gear,
      ride.pushing || ride.fallen ? 0 : ride.engineThrottle,
      !playing || foot.stored || ride.fuel.get(ride.spec.id) <= 0,
      ride.audioBrakeInput,
      ride.engine,
      ride.suspension.acceleration,
      ride.frontContact,
      ride.rearContact,
      !playing||document.hidden?'muted':foot.riding?'riding':'walking',
      ride,
    );
    const listener=person();
    sound.updateTraffic(playing&&!document.hidden&&sound.ambience>0?traffic.nearbySounds(listener):[],listener,right);
    sendPlayerState();
    const peer=network.assistance&&remoteRiders.peers.get(network.assistance.peer)?.bike.root.position;
    assistView.update(playing?network.assistance:undefined,assistCandidate(),network.clock,
      {x:ride.x,y:ride.visualY,z:ride.z},peer);
    // Continue broadcasting the stationary player while reading a local conversation.
    function sendPlayerState(){
    if(network.session?.trafficEnabled&&network.canSendState(now))network.couriers(deliveries.poses);
    if (network.canSendState(now)) network.send(
      {
        gaze: bike.riderRig.gaze,
        mechanical:{
          crank:ride.engine.ignition==='starting'&&!ride.engine.pedal?ride.engine.starterRate:0,
          roughness:Math.max(sound.oilRoughness,Math.max(0,((ride.equipment.maintenance?.plugWear??0)-50)/50)),
          misfire:Math.max(Math.min(1,Math.abs(ride.plugMiss)),sound.plugWear>=70&&ride.engine.revMatchTime>0?.55:0),
          lightStrength:activeBattery().batteryCharge<=0?0:ride.engine.dimPanel?.4:1,
        },
        crash: crashPose(),
        ...homePresence(),
        walker: walkerPose(),
        headlightOn,
        highBeam: headlightOn && highBeam,
        pose: networkPose(),
        frontCompression: ride.suspension.front.travel,
        rearCompression: ride.suspension.rear.travel,
        frontWheelSpeed: ride.frontWheelSpeed,
        rearWheelSpeed: ride.rearWheelSpeed,
        airborne: ride.airborne,
        patrolId: traffic.responding!==undefined&&traffic.responding>=0?traffic.responding:undefined,
        verticalVelocity: ride.verticalVelocity,
        landingImpact: ride.landingImpact,
        dirt: bike.dirt.value,
        clothingDirt: bike.riderRig.clothingDirt.value,
        finish: ride.equipment.finish,
        rimColor: ride.equipment.rimColor,
        boxColor: ride.equipment.boxColor,
        mirrors: ride.equipment.mirrors,
        kit: ride.equipment.kit,
        registration: bike.licensePlate?.code,
        femaleRider: settings.femaleRider,
        skinTone: settings.skinTone,
        parts: settings.parts,
        riderColors: activeColors(settings),
        fullFace: settings.fullFace,
        trailHelmet: settings.trailHelmet,
        jetHelmet: settings.jetHelmet,
        stormHelmet: settings.stormHelmet,
        schoolBike:personal&&!friendBike?true:undefined,
        vehicleId: ride.spec.id,
        color: friendBike?friendBike.color:personal?schoolYellow:bikeColors[settings.vehicle],
        bodyLean: ride.bodyLean,
        wheelie: ride.wheelie,
        fallen: ride.fallen,
        braking: playing && ride.brakeInput > 0.05,
        clutchLever: handLevers?.clutchLever || undefined,
        frontBrake: handLevers?.frontBrake || undefined,
        drifting: playing && ride.drift.active,
        burnoutSpeed: playing ? ride.burnoutSpeed : 0,
        cargo: bike.cargo.visible,
        petUnlocked: career.state.job?.profession!=='taxi' && career.state.pet && caramelosMission.petUnlocked,
        revMatchSequence: ride.engine.revMatchSequence,
        gear: ride.gear,
        rpm: onlineRpm(),
        x: ride.x,
        y: ride.visualY,
        z: ride.z,
        heading: ride.heading,
        speed: playing ? ride.speed : 0,
        pitch: ride.visualPitch,
        lean: ride.visualLean,
        steer: ride.steer,
        barAngle: ride.handlebarAngle,
      },
      now,
      false,
      {battery:activeBattery().batteryCharge<15?'low':activeBattery().batteryCharge>40?'donor':'ok',
       forward:playing&&assistMotion.forward,move:playing&&assistMotion.move,pushing:playing&&foot.mode==='PUSHING'},
    );
    }
    camera.camera.updateMatrixWorld();
    const sheltered=rain.update(weatherTime,weather.rain,day.daylight,camera.camera,
      camera.firstPerson && !crashView.active,settings.quality,renderer.domElement.height);
    washJet.update(dt,bike,playing&&washing?washInReach():undefined);
    sound.updateWeather(playing&&!document.hidden ? weather : undefined,sheltered,playing&&washing);
    sound.updateRemotes(
      camera.camera.position,
      camera.camera.matrixWorld.elements,
      network.connected && !document.hidden,
      remoteRiders.peers,
    );
    hudTimer += dt;
    fuelSaveTimer += dt;
    if (fuelSaveTimer > 5) {
      fuelSaveTimer = 0;
      saveTravel();
      void ride.fuel.save().catch(() => notify("Falha ao salvar combustível"));
      saveDirt(dirtLevels,bike.riderRig.clothingDirt.value);
      saveWear(settings.vehicle);
    }
    // A shift rebounds faster than the map and the rest of the HUD refresh.
    const pushMode=pushGears();
    el('touch-shifts').classList.toggle('hidden',!pushMode&&settings.transmission!=='manual');
    const pushLabel=pushMode?'Embreagem':'Ré';
    if(reverseTouch.textContent!==pushLabel||reverseTouch.dataset.vehicle!==ride.spec.id){
      reverseTouch.dataset.vehicle=ride.spec.id;
      reverseTouch.textContent=pushLabel;
      reverseTouch.setAttribute('aria-label',pushMode?'Segurar a embreagem':bike.pickup?'Segurar para dar ré':'Empurrar para trás');
    }
    const gearText = pushMode&&foot.mode==='PUSHING'?('EMPURRANDO · '+(ride.gear||'N')+' · '+bumpSpeed(ride.spec.id)+' km/h p/ tranco'):!foot.riding
      ? network.passengerOf ? "GARUPA" : foot.mode === "PUSHING" ? "EMPURRANDO" : "A PÉ"
      : !bike.pickup && ride.speed < -0.02
        ? "EMPURRANDO"
        : `${ride.spec.gears === 1 ? "SEM CÂMBIO" : `${ride.gear===-1?"R":ride.gear || "N"} · ${settings.transmission === "automatic" ? "AUTO" : "MANUAL"}`} · ${Math.round(ride.engine.indicatedRpm / 100) * 100} RPM${ride.engine.limiting ? " · CORTE" : ""}${ride.engine.lugging ? " · ENGASGANDO" : ""}${ride.drift.active && ride.speed > 0.5 ? " · DERRAPADA" : ""}`;
    const submerged=!ride.engine.running&&!ride.fallen&&(fordContact||foot.mode==='PUSHING')&&ride.intakeSubmerged;
    const status=submerged?'0 RPM · ENTRADA DE AR SUBMERSA':gearText;
    if (gearIndicator.textContent !== status) gearIndicator.textContent = status;
    if (hudTimer > 0.15) {
      hudTimer = 0;
      mapHeading = NaN;
      const task = career.state.job;
      updateDeliveryMarker(
        playing ? (destination(career.state) ?? null) : null,
        now,
      );
      const npcStart = performancePanel.enabled ? performance.now() : 0;
      if (playing)
        npc.update(
          { x: ride.x, z: ride.z, name: "" },
          camera.camera,
          obstacles,
          task?.profession==='mechanic' ? target(task) : task?.returning ? task.from : null,
          !!task,
          career.state.cooldowns,
        );
      if (performancePanel.enabled)
        performancePanel.npcMs = performance.now() - npcStart;
      roadLife.update(playing&&!personal);
      petToggle.disabled = taxi || !caramelosMission.petUnlocked || network.hasPassenger || !!network.passengerOf;
      petToggle.checked = caramelosMission.petUnlocked && career.state.pet;
      const icon=weather.rain>.68?"⛈":weather.rain>.03?"☂":weather.mist>.3?"≋":weather.clouds>.45?"☁":day.night>.5?"☾":"☀";
      const clock=el("world-time");
      clock.title=weather.label;
      clock.textContent =
        `${dateLabel(today(career.state)).slice(0,5)} · ${icon} ${String(Math.floor(day.hour)).padStart(2, "0")}:${String(Math.floor((day.hour % 1) * 60)).padStart(2, "0")}`;
      const passengerSpeed=passengerHost?.frames.at(-1)?.state.speed;
      el("speed").textContent = String(Math.round(Math.abs(passengerSpeed??ride.speed) * 3.6));
      syncCruiseIndicator();
      const near = pois.reduce((a, b) =>
        Math.hypot(a.x - person().x, a.z - person().z) <
        Math.hypot(b.x - person().x, b.z - person().z)
          ? a
          : b,
      );
      el("place").textContent = exploration.known(near)?near.name:"Vale do Horizonte";
      el("trip").textContent =
        `${(ride.distance / 1000).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km · ${contact}`;
      const ratio = ride.fuel.ratio(ride.spec.id),
        fuel = ride.fuel.get(ride.spec.id),
        station = stations.find(
          (s) => Math.hypot(ride.x - s.x, ride.z - s.z) < 12,
        ),
        route = nearestTravelRoute(ride.x, ride.z, ride.y),
        progress = ((route.index / (road.length - 1)) * roadLength) / 1000;
      forestDensity=foot.riding&&route.track===interior.forest?1-T.MathUtils.smoothstep(route.distance,8,48):biomeAt(avatar.x,avatar.z).forest;
      updateRadars(route,ride,driving(),radarDay());
      el("fuel-level").textContent =
        `${fuel.toFixed(1)} L · ${Math.round(ratio * 100)}%${ratio < RESERVE_RATIO ? " · RESERVA" : ""}`;
      (el("fuel-meter") as HTMLMeterElement).value = ratio;
      let next=stations[0],nearestDistance=Infinity;
      for(const site of stations){
        const distance=Math.hypot(site.x-ride.x,site.z-ride.z);
        if(distance<nearestDistance){next=site;nearestDistance=distance}
      }
      const atWash = !foot.stored && world.washBays.some((b) => inWashBay(b, ride.x, ride.z));
      el("dirt-level").textContent =
        `Sujeira · moto ${Math.ceil(bike.dirt.value*100)}% · roupa ${Math.ceil(bike.riderRig.clothingDirt.value*100)}%`;
      el("fuel-hint").textContent = station
          ? ratio >= 1 - 1e-9
            ? "Tanque cheio"
            : career.state.money < 0.01
              ? "Saldo insuficiente · R$ 7,00/L"
              : refueling
                ? "Abastecendo · "+cash(GAS_PRICE)+"/L"
                : cash(GAS_PRICE)+"/L · pare e escolha o valor"
          : fuel <= 0
            ? "Tanque vazio · desça com V e empurre com P"
            : exploration.known(next)?`${next.name}: ${(nearestDistance / 1000).toFixed(1)} km em linha reta`:"";
      footButton.hidden = leavingCabin() ||
        !playing || seated ||
        crashView.active ||
        !!network.passengerOf ||
        (foot.riding
          ? Math.abs(ride.speed) > 0.12
          : foot.mode !== "WALKING" || (!foot.near(ride)&&!parkedNear()));
      footButton.textContent = ride.fallen
        ? lifting?"Levantando…":"Levantar moto · V"
        : foot.riding
          ? "Descer · V"
          : bike.pickup?"Entrar · V":"Montar · V";
      const truckTarget=bedAction();
      bedButton.hidden=!truckTarget;
      bedButton.textContent=truckTarget==='own'?'Caçamba · J':'Carona com minha moto · J';
      pushButton.hidden = leavingCabin() || !!bike.pickup ||
        !playing || seated ||
        !!network.passengerOf ||
        !(
          foot.mode === "PUSHING" ||
          (foot.mode === "WALKING" && (foot.near(ride)||!!parkedNear()))
        );
      pushButton.textContent =
        foot.mode === "PUSHING" ? "Soltar moto · P" : "Empurrar moto · P";
      const loanOwner=nearbyLoan();
      carpoolButton.hidden=!playing||leavingCabin()||(!loanOwner&&!network.passengerOf&&!nearbyDriver());
      carpoolButton.textContent=network.passengerOf?(network.inBed?'Descer com moto · F / A / ✕':'Descer da carona · F / A / ✕'):
        loanOwner?"Pilotar moto ligada · F / A / ✕":"Pegar carona · F / A / ✕";
      if(atWash){
        el("fuel-hint").textContent=bike.dirt.value===0?"Moto limpa":
          foot.riding?"Lava-jato · desça da moto com V":
          washing?`Lavando ${washPass.progress(bike.dirt.value)}% · arraste para mirar`:
          washInReach()?"Segure F / A / ✕ ou Lavar":"Caminhe até a mangueira do lava-jato";
      }else if (station || pumpInReach())
        el("fuel-hint").textContent = foot.riding
          ? "Desça da moto · V"
          : pumpInReach()
              ? "F / A / ✕ · escolher valor e abastecer"
              : "Aproxime a moto e caminhe até a bomba";
      el("route-progress").textContent =
        route.track.id === "main"
          ? `Horizonte · km ${progress.toFixed(1)} / ${(roadLength / 1000).toFixed(1)}`
          : `${route.track.name} · ${route.track.surface}`;
      syncGps();
      if (gps.goal) {
        el("route-progress").textContent = gps.path
          ? gps.goal.name + " · " + (gps.remaining / 1000).toFixed(1) + " km"
          : gps.goal.name + " · sem acesso rodoviário";
      }
      el("gamepad-status").textContent = pad.connected
        ? "Controle conectado · mapeamento padrão"
        : "Conecte um controle padrão e pressione um botão.";
    }
    // The illustrated title fills the viewport. Keep input and networking alive behind it.
    if(!el("intro").classList.contains("hidden"))return;
    if(now-lastPresented<1000/settings.targetFps-1)return;
    const heading = foot.riding ? ride.heading : foot.heading;
    if (!Number.isFinite(mapHeading) || Math.abs(heading-mapHeading) > .008) {
      drawMap(heading);
      bike.touring.gps(routeCanvas,ride.speed);
    }
    const presentedFrameMs=Number.isFinite(lastPresented)?now-lastPresented:1000/settings.targetFps;
    lastPresented=now;
    const renderStart = performancePanel.enabled ? performance.now() : 0;
    renderer.shadowMap.autoUpdate=false;
    const moving=shadowFocus.distanceToSquared(sun.target.position)>.0025;
    if((presentedFrames++&1)===0&&(moving||now-lastShadow>=150||!sun.shadow.map)){
      renderer.shadowMap.needsUpdate=true;
      lastShadow=now;
      shadowFocus.copy(sun.target.position);
    }
    if(renderer.shadowMap.needsUpdate){
      sun.updateMatrixWorld();sun.target.updateMatrixWorld();
      sun.shadow.updateMatrices(sun);
    }
    frontView.set(camera.camera);
    npc.applyView(camera.camera.position,visibleToRider);
    if(ride.airborne||foot.stored||ride.fallen)bikeContact.value.setScalar(0);
    else bikeContact.value.set(ride.x,ride.z,Math.sin(ride.heading),Math.cos(ride.heading));
    world.cull(camera.camera,renderer.shadowMap.needsUpdate?sun.shadow.getFrustum():undefined);
    const activeEffects=playing&&!crashView.active;
    const motionEnabled=activeEffects&&foot.riding&&settings.motionBlur&&!reducedMotion.matches;
    const blurAmount=motionAmount(ride.speed,motionEnabled);
    const shafts=activeEffects?rideEffects.visibleShafts(camera.camera,sun,
      dayCycle.sunlight*shaftAmount(day.elevation,forestDensity,weather.clouds,weather.mist)):0;
    const blur=rideEffects.renderScene(renderer,scene,camera.camera,blurAmount,now,shafts,
      motionEnabled&&!ride.fallen?bike:undefined,bike.pickup?ride.rearWheelSpeed:ride.burnoutSpeed||ride.rearWheelSpeed,ride.frontWheelSpeed);
    world.restoreView();
    const sceneEnd=performancePanel.enabled?performance.now():0;
    rideEffects.render(renderer,camera.camera,sun,foot.riding?bike.root.position:null,blur,shafts,settings.quality,ride.heading,ride.pitch);
    if(settings.adaptiveQuality&&adaptiveResolution.update(presentedFrameMs,Math.min(presentedFrameMs/1000,0.1),settings.targetFps)){
      sizeCanvas(adaptiveResolution.scale);
    }
    const effectsEnd=performancePanel.enabled?performance.now():0;
    if ((playing||mirrorPreview) && foot.riding) {
      rearMirror.capture(scene, ride, now, sun,world.cull);
      world.restoreView();
      rearMirror.renderOverlay();
    }
    if (performancePanel.enabled) {
      performancePanel.renderMs = performance.now() - renderStart;
      if(performancePanel.renderMs>1000/settings.targetFps){
        performancePanel.mark('scene='+(sceneEnd-renderStart).toFixed(1)+' fx='+(effectsEnd-sceneEnd).toFixed(1)+' mirror='+(performance.now()-effectsEnd).toFixed(1));
      }
      const programs=renderer.info.programs?.length??0;
      if(programs!==lastPrograms){performancePanel.mark('programs='+programs+' '+renderer.info.programs?.at(-1)?.cacheKey.split(',',1)[0]);lastPrograms=programs}
      if(previousGear!==ride.gear){performancePanel.mark('gear='+ride.gear);previousGear=ride.gear}
      if(presentedFrames===1)performancePanel.assetMs=performance.now()-assetStart;
      performancePanel.end(renderer, presentedFrames===1?0:presentedFrameMs, world, npc);
    }
  }
  if (
    !location.search.includes("inspect") &&
    !new URLSearchParams(location.search).has("room")
  )
    try {
      const saved=localProgress().read().data.soloPosition;
      if (saved) {
        // Older saves allowed free access to every garage.
        for(const home of world.homes){
          if(home.owned)continue;
          if(home.inside({x:saved.bx,z:saved.bz})){
            saved.bx=home.garage.x;saved.bz=home.garage.z;
          }
          if(saved.walking&&home.inside(saved)){
            saved.x=home.entry.x;saved.z=home.entry.z;
          }
        }
        world.update(saved.bx, saved.bz, 0);
        if(saved.bx<-6000&&saved.bz<3500)while(!world.ready){
          world.update(saved.bx,saved.bz,performance.now(),0,0,true);
          await new Promise<void>(r=>requestAnimationFrame(()=>r()));
        }
        foot.restore(ride,{...saved,id:settings.vehicle,engineRunning:saved.id===settings.vehicle&&saved.engineRunning!==false},obstacles);
      }
    } catch {}
  const parkedSave=career.state.finance?.parking;
  foot.stored=impounded(career.state,settings.vehicle)||!!parkedSave?.stored||!!parkedSave?.list.some(v=>v.id===settings.vehicle);
  if(schoolResult){
    returnToSchool(foot,ride,obstacles);
  }else if(foot.stored){
    ride.engine.stop();
    if(foot.riding){
      const home=world.homes[0];
      foot.disembark(home.bay.x,home.bay.z-1.15,0,obstacles,home.y);
    }
  }
  updateParking();
  // Prepare the initial neighbourhood before handing control to the rider.
  progress(62);
  const initialFocus=foot.riding?ride:foot;
  world.update(initialFocus.x,initialFocus.z,performance.now(),0,0,true);
  const initialTasks=Math.max(1,world.queue.pending);
  while (world.queue.pending) {
    world.update(initialFocus.x,initialFocus.z,performance.now(),0,0,true);
    progress(62+Math.floor(17*(1-world.queue.pending/initialTasks)));
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => resolve()),
    );
  }
  progress(80);
  await npc.prepare(renderer, camera.camera);
  progress(85);
  await traffic.preload(renderer);
  if(!online&&soloTrafficEnabled)await startSoloTraffic();
  await prepareLoans();
  prepareDeliveries();
  progress(90);
  // Use the real framebuffer behind the loader. A render target alone compiles
  // a different tone mapping / output colour variant. Keep light counts intact.
  function warmDraw(root:T.Object3D){
    const scissor=renderer.getScissor(new T.Vector4()),test=renderer.getScissorTest();
    const hidden:T.Object3D[]=[],culled:T.Object3D[]=[];
    try{
      root.traverse(o=>{
        if(o instanceof T.Light)return;
        if(!o.visible){hidden.push(o);o.visible=true}
        if(o.frustumCulled){culled.push(o);o.frustumCulled=false}
      });
      renderer.setScissor(0,0,2,2);renderer.setScissorTest(true);
      renderer.render(scene,camera.camera);
      rearMirror.warmDraw(scene);
    }finally{
      for(const o of hidden)o.visible=false;
      for(const o of culled)o.frustumCulled=true;
      renderer.setScissor(scissor);renderer.setScissorTest(test);
    }
  }
  // ANGLE can defer work until the next present. Poll without blocking the UI.
  async function waitForDraws(){
    const gl=renderer.getContext() as WebGL2RenderingContext;
    const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    if(!fence)return;
    gl.flush();
    try{
      while(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)
        await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
    }finally{gl.deleteSync(fence)}
  }
  const distant=new T.Group();
  traffic.stageDistant(distant);
  const releaseRocks=world.stageRocks(distant);
  scene.add(distant);
  try{
    await renderer.compileAsync(scene, camera.camera);
    await rearMirror.prepare(scene);
    warmDraw(scene);
  }finally{scene.remove(distant);releaseRocks()}
  await waitForDraws();
  if(online)await prepareOnline();
  await audioReady;
  progress(97);
  // Also exercise full-size colour, depth and shadow attachments at spawn.
  // A scissored draw alone can leave driver work until the first real view.
  bike.root.position.set(ride.x,ride.visualY,ride.z);
  bike.root.rotation.y=ride.heading;
  camera.update(ride,0,ride.spec.eyeHeight,bike.body,bike.riderRig.neckPivot);
  camera.initialized=false;
  camera.camera.updateMatrixWorld();
  const spawnTime=(career.state.finance?.time??initial(career.state).time)-startTime+dayMs;
  dayCycle.update(spawnTime,ride.x,ride.y,ride.z,coastalBlend(ride.x,ride.z),camera.camera.far);
  sun.updateMatrixWorld();sun.target.updateMatrixWorld();
  sun.shadow.updateMatrices(sun);
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  world.cull(camera.camera,sun.shadow.getFrustum());
  const warmBlur=settings.motionBlur&&!reducedMotion.matches;
  const exposure=rideEffects.renderScene(renderer,scene,camera.camera,warmBlur?1:0,NaN,1);
  world.restoreView();
  rideEffects.render(renderer,camera.camera,sun,bike.root.position,exposure,1,settings.quality);
  rearMirror.setActive(true);
  try{rearMirror.capture(scene,ride,performance.now(),sun,world.cull)}
  finally{world.restoreView();rearMirror.setActive(false)}
  await waitForDraws();
  lastPrograms=renderer.info.programs?.length??0;
  if (import.meta.env.DEV)
    (window as any).__motoTrail = {
      world,
      ride,
      scene,
      camera,
      renderer,
      traffic,
      npc,
      performancePanel,
      network,remoteRiders,sound,foot,crashView,prepareOnline,camp,career,
      dayCycle,
      stations,
      villages: pois.filter((p) => p.kind === "village"),
      resume,
      pause,
    };
  (el("start") as HTMLButtonElement).disabled = false;
  function checkInstallments(checkpoint?:VehicleId){
    const ids=overdueBikes(career.state,checkpoint);
    if(!ids.length){
      const day=today(career.state);
      const lastDay=career.state.owned.find(id=>isMotorcycle(id)&&!impounded(career.state,id)&&career.state.finance?.loans[id]?.due===day-week+1);
      if(lastDay)notify('Último dia para pagar · '+getVehicle(lastDay).name+' será recolhida amanhã');
      else if(nextDue(career.state)<=day)notify('Parcelas a pagar · Celular → Monetra → Conta');
      return;
    }
    const job=career.state.job;
    let removed:VehicleId[]=[];
    career.changeNow(s=>{removed=repossess(s,checkpoint,settings.vehicle)},()=>{
      if(!removed.length)return;
      network.impound(removed);
      if(soloBed){
        soloBed=soloBed.filter(v=>v.passenger||!removed.includes(v.id));
        if(!soloBed.length)soloBed=undefined;
      }
      if(job&&removed.includes(job.vehicle))clearCanceledFreight(job);
      if(removed.includes(settings.vehicle)){
        if(personal)personal.stored=true;
        else{
          foot.stored=true;
          ride.speed=0;ride.engine.stop();headlightOn=false;setBeam(false);deactivateCruise();
          if(foot.mode!=='WALKING')foot.disembark(ride.x,ride.z,ride.heading,nearbyObstacles(),ride.y);
        }
        saveTravel();
        network.syncCheckpoint();
      }
      // Sleep and exhaustion also post messages during the same transition.
      setTimeout(()=>notify('Recolhimento por atraso · '+removed.map(id=>getVehicle(id).name).join(', ')+' · Pague as parcelas vencidas no Monetra'),0);
    });
  }
  career.onNewDay(checkInstallments);
  career.collectAutopay();
  // The simulation stops in menus. Check real deadlines even while paused.
  setInterval(()=>{
    const crew=career.state.carrier?.crew;
    if(!crew||network.recovery)return;
    try{
      if(cloudMenu.carrierTiming()===3&&crew.some(w=>w.trip&&w.trip.realDue===undefined))
        career.resumeDeliveries();
      else if(crew.some(w=>w.trip?.realDue!==undefined&&w.trip.realDue<=Date.now()))
        career.collectAutopay();
      else return;
      phone.refreshCompany();
    }catch{notify('Falha ao salvar entregas da transportadora')}
  },1000);
  if(overdueBikes(career.state).length)checkInstallments();
  if(!trafficPreview)network.restore();
  requestAnimationFrame(frame);
  renderer.domElement.addEventListener("webglcontextlost", (e) => {
    sound.updateWeather();
    sound.update(0,ride.gear,0,true);
    e.preventDefault();
    playing = false;
    updateHorn();
    el("error").classList.remove("hidden");
    el("error").textContent =
      "A conexão com a placa gráfica foi interrompida. Recarregue a página para continuar.";
  });
}

// Bloquear o menu de contexto durante o jogo
document.addEventListener("contextmenu", (event) => {
  event.preventDefault();
});

// Impedir o arraste de imagens
document.addEventListener("dragstart", (event) => {
  event.preventDefault();
});
