import {camps,campCommand} from './camp.mjs';
import {courierTraffic,validDelivery,shareDeliveries} from '../src/couriers.mjs';
import {finishes,validKit,validMirror} from '../src/custom-kit.mjs';
import {bedCapacity,normalizeBed} from '../src/parking.mjs';
import {blockedBay,fleets,parkingCommand,restoreParking,releaseGuestBikes,validRegistration} from './parking.mjs';
import {RoomTraffic} from './traffic.mjs';
import {reverseLimit,roomSpeedLimit,speedVersion} from '../src/ride-limits.mjs';
import {reservationMs, trackReturnPoint, parkedState, checkpoint} from './ride-reservation.mjs';
import {roomMotocross} from './motocross.mjs';
import {motocrossTimingVersion} from '../src/motocross-results.mjs';
import {trafficDensities,defaultTrafficDensity,isTrafficDensity,maxRoomTraffic} from '../src/traffic-density.mjs';
import {TrafficContacts} from './traffic-contacts.mjs';
import {roomAssistance} from './assistance.mjs';
import {assistanceVersion,validSymptoms,symptomFields} from '../src/assistance-rules.mjs';
import roadConfig from "../src/road-event-config.json" with { type: "json" };
import http from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import { randomBytes, createHash } from "node:crypto";
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  existsSync,
} from "node:fs";
import { resolve } from "node:path";
export const WORLD = "vale-horizonte-v11";
const hash = (token) => createHash("sha256").update(token).digest("hex");
const validVehicle = (id) =>
  [
    "gsx750",
    "pop",
    "cub",
    "urban",
    "caloi",
    "cg150",
    "biz",
    "r15",
    "xj6",
    "harley",
    "ktm450","yz450f","crf450r",
    "xt660r",
    "saveiro",
    "tiger660",
    "tiger800",
    "sahara",
    "twister",
    "africaTwin",
    "r1200gs",
  ].includes(id);
const finite = (v, min, max) =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
const rpmLimit = {
  gsx750: 14500,
  twister: 9000,
  africaTwin: 8500,
  r1200gs: 8500,
  biz: 8500,
  r15: 11000,
  xj6: 11500,
  harley: 6200,
  ktm450: 9500, yz450f:9500, crf450r:9500,
  xt660r: 7500,
  saveiro: 6500,
  tiger660: 12000,
  tiger800: 10000,
  sahara: 8500,
  cg150: 9500,
  pop: 8500,
  cub: 9200,
  urban: 10000,
  caloi: 6500,
};
function validWalker(w) {
  return (
    w === undefined ||
    (w &&
      finite(w.x, -39970, 39970) &&
      finite(w.z, -39970, 39970) &&
      finite(w.y, -100, 1200) &&
      finite(w.heading, -1e6, 1e6) &&
      finite(w.phase, -7, 7) &&
      finite(w.blend, 0, 1) &&
      finite(w.stride, 0, 1) &&
      finite(w.hold, 0, 1) &&
      (w.side === 1 || w.side === -1))
  );
}
function validCrash(c) {
  return (
    c === undefined ||
    (c &&
      [c.bike, c.rider].every(
        (b) =>
          b &&
          Array.isArray(b.p) &&
          b.p.length === 3 &&
          b.p.every((v) => finite(v, -40000, 40000)) &&
          Array.isArray(b.q) &&
          b.q.length === 4 &&
          b.q.every((v) => finite(v, -1, 1)) &&
          Math.abs(b.q.reduce((n, v) => n + v * v, 0) - 1) < 0.02,
      ))
  );
}
const outfits=['original','cria','trilheiro','viajeiro','esportivo','casual','motoboy','bobojaco'];
export function validState(s) {
  return (
    s &&
    (s.homeKeys===undefined||Number.isInteger(s.homeKeys)&&s.homeKeys>=1&&s.homeKeys<=127) &&
    (s.openHome===undefined||Number.isInteger(s.openHome)&&s.openHome>=0&&s.openHome<7) &&
    validCrash(s.crash) &&
    validSymptoms(s.mechanical) &&
    (s.gaze === undefined || (s.gaze != null &&
      finite(s.gaze.yaw,-1.15,1.15) && finite(s.gaze.pitch,-.39,.44))) &&
    (s.pose === undefined ||
      (s.pose &&
        finite(s.pose.stand, 0, 1) &&
        finite(s.pose.rise, -0.08, 0.21) &&
        finite(s.pose.sideLean,-.55,.55) &&
        finite(s.pose.brace, -1, 1) &&
        finite(s.pose.absorption, 0, 0.08))) &&
    validWalker(s.walker) &&
    (s.frontCompression === undefined ||
      finite(s.frontCompression, -0.16, 0.16)) &&
    (s.rearCompression === undefined ||
      finite(s.rearCompression, -0.16, 0.16)) &&
    (s.frontWheelSpeed === undefined || finite(s.frontWheelSpeed, -200, 200)) &&
    (s.rearWheelSpeed === undefined || finite(s.rearWheelSpeed, -200, 200)) &&
    (s.airborne === undefined || typeof s.airborne === "boolean") &&
    (s.verticalVelocity === undefined || finite(s.verticalVelocity, -100, 100)) &&
    (s.landingImpact === undefined || finite(s.landingImpact, 0, 100)) &&
    (s.cargo === undefined || typeof s.cargo === "boolean") &&
    (s.clothingDirt === undefined || finite(s.clothingDirt,0,1)) &&
    (s.finish === undefined || finishes.includes(s.finish)) &&
    [s.rimColor,s.boxColor].every(c=>c===undefined||typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c)) &&
    (s.kit===undefined||validKit(s.kit,s.vehicleId)) &&
    (s.mirrors===undefined||validMirror(s.mirrors)) &&
    (s.registration===undefined||validRegistration(s.registration)) &&
    (s.dirt === undefined || finite(s.dirt, 0, 1)) &&
    (s.trailHelmet === undefined || typeof s.trailHelmet === "boolean") &&
    (s.stormHelmet === undefined || s.stormHelmet === false || (s.stormHelmet === true && s.fullFace === true)) &&
    (s.jetHelmet === undefined || typeof s.jetHelmet === "boolean") &&
    [s.trailHelmet,s.fullFace,s.jetHelmet].filter(Boolean).length<=1 &&
    (s.fullFace === undefined || typeof s.fullFace === "boolean") &&
    (s.skinTone === undefined || (Number.isInteger(s.skinTone) && s.skinTone >= 0 && s.skinTone < 4)) &&
    (s.femaleRider === undefined || typeof s.femaleRider === "boolean") &&
    (s.riderColors === undefined || (s.riderColors && typeof s.riderColors === 'object' && !Array.isArray(s.riderColors) &&
      Object.entries(s.riderColors).every(([key,v])=>['top','trim','pants','shoes','shoeTrim','gloves','shell','decal'].includes(key) &&
        Number.isInteger(v) && v>=0 && v<=0xffffff))) &&
    (s.parts === undefined || (!!s.parts && typeof s.parts==='object' && !Array.isArray(s.parts) &&
      Object.entries(s.parts).every(([k,id])=>
        (k==='hair'&&id==='loose')||
        (k==='backpack'&&['none','small','medium','large','motoboy','viajeiro'].includes(id))||
        (k==='top'&&['moletom','redbull','couro'].includes(id))||(k==='shoes'&&['airforce','jordan'].includes(id))||(k==='pants'&&id==='baggy')||(k==='pants'&&id==='curto'&&s.femaleRider===true)||(['top','pants','shoes','gloves'].includes(k)&&outfits.includes(id))))) &&
    (s.outfit === undefined || outfits.includes(s.outfit)) &&
    validVehicle(s.vehicleId) &&
    (s.color === undefined ||
      (typeof s.color === "string" && /^#[0-9a-fA-F]{6}$/.test(s.color))) &&
    (s.bodyLean === undefined || finite(s.bodyLean, -1, 1)) &&
    (s.wheelie === undefined || finite(s.wheelie, 0, 100)) &&
    (s.fallen === undefined || typeof s.fallen === "boolean") &&
    (s.burnoutSpeed === undefined || finite(s.burnoutSpeed, 0, 50)) &&
    (s.drifting === undefined || typeof s.drifting === "boolean") &&
    (s.highBeam === undefined || typeof s.highBeam === "boolean") &&
    (s.patrolId === undefined || (Number.isSafeInteger(s.patrolId) && s.patrolId >= 0)) &&
    (s.headlightOn === undefined || typeof s.headlightOn === "boolean") &&
    (s.braking === undefined || typeof s.braking === "boolean") &&
    (s.clutchLever === undefined || finite(s.clutchLever,0,1)) &&
    (s.frontBrake === undefined || finite(s.frontBrake,0,1)) &&
    (s.petUnlocked === undefined || typeof s.petUnlocked === "boolean") &&
    (s.revMatchSequence === undefined ||
      (Number.isSafeInteger(s.revMatchSequence) && s.revMatchSequence >= 0)) &&
    (s.brake === undefined || finite(s.brake, 0, 1)) &&
    (s.gear === undefined ||
      (Number.isSafeInteger(s.gear) && s.gear >= (s.vehicleId==='saveiro'?-1:0) && s.gear <= 6)) &&
    (s.rpm === undefined || finite(s.rpm, 0, rpmLimit[s.vehicleId])) &&
    finite(s.x, -39970, 39970) &&
    finite(s.z, -39970, 39970) &&
    finite(s.y, -100, 1200) &&
    finite(s.heading, -1e6, 1e6) &&
    finite(s.pitch, -1.6, 1.6) &&
    finite(s.lean, -0.8, 0.8) &&
    finite(s.steer, -1, 1) &&
    (s.barAngle === undefined || finite(s.barAngle, -.7, .7)) &&
    finite(s.speed,-reverseLimit(s.vehicleId),roomSpeedLimit(s.vehicleId)) &&
    Number.isSafeInteger(s.sequence) &&
    s.sequence >= 0
  );
}
// A loan bike is visible in the room but never becomes a garage or reconnect vehicle.
const schoolBikes=new WeakMap();
// A loan is tied to both live connections. Never serialize it into a reservation.
const loans=new WeakMap(), available=new WeakSet(), returning=new WeakSet();
function canBorrow(p){
 const s=p.state,w=s.walker;
 return !!p.socket&&!p.offlineAt&&available.has(p)&&!loans.has(p)&&!returning.has(p)&&
  !schoolBikes.has(p)&&!p.passengerOf&&!p.stored&&!s.fallen&&!s.airborne&&
  s.vehicleId!=='caloi'&&s.rpm>0&&Math.abs(s.speed)<=.12&&w?.blend>=.99&&w.hold<=.05;
}
function compatibleJacket(state,supportsJacket){
 if(supportsJacket||state.parts?.top!=='couro')return state;
 return {...state,parts:{...state.parts,top:'original'}};
}
const publicMember = (p) => ({
  id: p.id,
  name: p.name,
  connected: !!p.socket && !p.offlineAt,
  state: {
    ...(loans.get(p)?.driver===p?loans.get(p).state:schoolBikes.get(p)??p.state),
    canBorrow:canBorrow(p)||undefined,
    borrowed:loans.get(p)?.driver===p||undefined,
    stored:loans.get(p)?.owner===p||!!p.stored&&!schoolBikes.has(p)&&!loans.has(p),
    passengerOf:p.passengerOf,
    bed:p.state.vehicleId==='saveiro'?p.bed:undefined,
    inBed:!!p.inBed,
    braking: !!(loans.get(p)?.state.braking ?? schoolBikes.get(p)?.braking ?? p.state.braking ?? (p.state.brake ?? 0) > 0.05),
  },
});
export function createGameServer({
  dataDir = resolve("server-data"),
  origins = [
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174",
    "http://localhost:5173",
  ],
  maxRooms = 50,
  assistanceCloud,
  trafficEnabled = process.env.TRAFFIC_ENABLED === undefined ? undefined : process.env.TRAFFIC_ENABLED === "1",
  trafficHz = Number(process.env.TRAFFIC_HZ)||10,
  trafficLimit = Number(process.env.TRAFFIC_LIMIT??maxRoomTraffic),
  trafficDriving = {
    minSpeed: Number(process.env.TRAFFIC_MIN_SPEED),
    maxSpeed: Number(process.env.TRAFFIC_MAX_SPEED),
    minGap: Number(process.env.TRAFFIC_MIN_GAP),
    regionLimit: Number(process.env.TRAFFIC_REGION_LIMIT ?? trafficDensities.high.regionLimit),
  },
} = {}) {
  mkdirSync(dataDir, { recursive: true });
  const file = resolve(dataDir, "rooms.json"),
    rooms = new Map();
  const expiredTokens=new Map();
  let dirty = false;
  let motocross=roomMotocross();
  if (existsSync(file)) {
    const saved = JSON.parse(readFileSync(file, "utf8"));
    motocross=roomMotocross(saved.motocross);
    if (saved.world === WORLD || saved.world === "vale-horizonte-v9")
      for (const room of saved.rooms) {
        const members = new Map(
          room.members.map(p => ({...p, offlineAt:p.offlineAt || p.lastSeen || room.updated}))
          .filter(p => Date.now() < p.offlineAt + reservationMs).map((p) => [
            p.id,
            { ...p, bed:normalizeBed(p.bed), inBed:undefined, socket: null, state:parkedState(p) },
          ]),
        );
        if (members.size) rooms.set(room.code, { ...room, instance:room.instance ?? randomBytes(16).toString('hex'), trafficEnabled:room.trafficEnabled ?? (trafficEnabled===true),
          trafficDensity:isTrafficDensity(room.trafficDensity)?room.trafficDensity:'low', members });
      }
  }
  function persist() {
    if (!dirty) return;
    const data = {
      world: WORLD,
      motocross:motocross.persist(),
      rooms: [...rooms.values()].map((r) => ({
        code: r.code,
        instance: r.instance,
        updated: r.updated,
        trafficEnabled: r.trafficEnabled,
        trafficDensity: r.trafficDensity,
        members: [...r.members.values()].map(({ socket, passengerOf, inBed, ...p }) => ({
          ...p,bed:normalizeBed(p.bed?.filter(b=>!b.passenger))
        })),
      })),
    };
    const temp = file + ".tmp";
    writeFileSync(temp, JSON.stringify(data), { mode: 0o600 });
    renameSync(temp, file);
    dirty = false;
  }
  function persistDeparture() {
    dirty = true;
    try { persist(); }
    catch (error) { console.error("Room checkpoint failed:", error.message); }
  }
  const server = http.createServer((req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.writeHead(req.url === "/health" ? 200 : 404);
    res.end(
      JSON.stringify(
        req.url === "/health"
          ? { ok: true, world: WORLD, campVersion:1, speedVersion, assistanceVersion, cloudAssistance:!!assistanceCloud, motocrossVersion:1,carrierVersion:2,flowVersion:1 }
          : { error: "Not found" },
      ),
    );
  });
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 4096,
    perMessageDeflate: false,
  });
  server.on("upgrade", (req, socket, head) => {
    if (
      req.url !== "/ws" ||
      !origins.includes(req.headers.origin) ||
      wss.clients.size >= 200
    ) {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) =>
      wss.emit("connection", ws, req),
    );
  });
  const send = (ws, data) => {
    if (ws?.readyState === WebSocket.OPEN && ws.bufferedAmount < 65536)
      ws.send(JSON.stringify(data));
  };
  // Proxies can drain bufferedAmount while the rider is still far behind.
  // Pace only replaceable frames, never admission, garage or recovery messages.
  const stream=(ws,data)=>{
    if(ws?.readyState!==WebSocket.OPEN||ws.bufferedAmount>16384)return;
    const now=performance.now();
    if(ws.probeAt!==undefined&&now-ws.probeAt>800){
      if(now-(ws.lastFrame[data.type]??0)<1000)return;
    }
    ws.lastFrame[data.type]=now;
    send(ws,data);
    if(ws.probeAt===undefined&&now>=ws.nextProbe){
      ws.probeAt=now;
      ws.nextProbe=now+1000;
      ws.ping('pace');
    }
  };
  const assistance=roomAssistance(send,{...assistanceCloud,persist:persistDeparture});
  function finishLoan(member){
    const loan=loans.get(member);
    if(!loan)return;
    const {driver,owner,returnState:point}=loan;
    for(const p of [owner,driver]){
      loans.delete(p);available.delete(p);returning.add(p);
    }
    const {x,y,z,heading}=point;
    owner.state={...owner.state,x,y,z,heading,speed:0,rpm:0,headlightOn:false,highBeam:false};
    owner.returnState=owner.state;
    const w=point.walker;
    const walker=w&&Math.hypot(w.x-x,w.z-z)<2?w:
      {...driver.state.walker,x:x+Math.cos(heading)*.85,y,z:z-Math.sin(heading)*.85};
    driver.state={...driver.state,walker};
    driver.returnState=driver.state;
    if(owner.checkpoint&&loan.fuel!==undefined)owner.checkpoint.fuel=Math.min(owner.checkpoint.fuel,loan.fuel);
    send(owner.socket,{type:'bikeLoan',action:'returned',state:owner.state,fuel:loan.fuel});
    send(driver.socket,{type:'bikeLoan',action:'end',state:driver.state});
    dirty=true;
  }
  function roomRoads(room, now) {
    room.roadEvents = (room.roadEvents ?? []).filter((e) => e.until > now);
    for(const e of room.roadEvents){
      if(e.kind!=='animals'||e.crossingAt!==undefined)continue;
      for(const member of room.members.values()){
        const p=member.state.walker??member.state;
        if(!member.socket||Math.hypot(p.x-e.x,p.z-e.z)>roadConfig.crossingRange)continue;
        e.crossingAt=now;
        e.until=now+roadConfig.crossingSeconds*1000;
        break;
      }
    }
    return room.roadEvents;
  }
  const broadcast = (r,periodic=false) => {
    const deliver=periodic?stream:send;
    if(releaseGuestBikes(r))dirty=true;
    const message = {
      type: "snapshot",
      world: WORLD,
      at: Date.now(),
      roadEvents: roomRoads(r, Date.now()),
      // Render the driver's personal bike as parked only during the loan.
      // Do not add a garage entry to the persisted fleet.
      parking:fleets(r).map(f=>{
        const loan=loans.get(r.members.get(f.owner));
        if(!loan)return f;
        if(loan.driver.id===f.owner&&f.active)f.list=[...f.list,f.active];
        f.active=null;
        return f;
      }),
      motocross:motocross.snapshot(r,Date.now()),
      camps:camps(r),
      players: [...r.members.values()].map(player=>({
        ...publicMember(player),assistVersion:assistance.supports(player)?assistanceVersion:undefined,
      })),
    };
    let legacy;
    for (const p of r.members.values()) {
      if(p.supportsJacket){deliver(p.socket,message);continue;}
      legacy??={...message,players:message.players.map(player=>({
        ...player,state:compatibleJacket(player.state,false),
      }))};
      deliver(p.socket,legacy);
    }
  };
  function dropPassenger(passenger,driver){
    if(!passenger.passengerOf)return;
    passenger.passengerOf=undefined;
    if(!driver)return;
    const {x,y,z,heading}=driver.state,cabin=driver.state.vehicleId==='saveiro';
    const side=cabin||passenger.state.walker?.side===-1?-1:1;
    function exitAt(anchor){
      const lateral=cabin?-1.26:side*1.15,forward=cabin?-.38:0;
      const sin=Math.sin(anchor.heading),cos=Math.cos(anchor.heading);
      return {x:anchor.x+lateral*cos+forward*sin,y:anchor.y,z:anchor.z-lateral*sin+forward*cos,heading:anchor.heading};
    }
    passenger.state.walker={...exitAt(driver.state),blend:1,side,phase:0,stride:0,hold:0};
    if(passenger.inBed){
      delete passenger.inBed;
      driver.bed=normalizeBed(driver.bed?.filter(b=>!b.passenger));
      Object.assign(passenger.state,{x:x-3.7*Math.sin(heading),y,z:z-3.7*Math.cos(heading),heading,speed:0,rpm:0});
      passenger.returnState=passenger.state;
      return;
    }
    const anchor=driver.returnState ?? driver.state;
    passenger.returnState={...(passenger.returnState ?? passenger.state),walker:{...passenger.state.walker,...exitAt(anchor)}};
  }
  function releaseCarpool(room,member){
    finishLoan(member);
    available.delete(member);returning.delete(member);
    dropPassenger(member,room.members.get(member.passengerOf));
    for(const passenger of room.members.values())if(passenger.passengerOf===member.id)dropPassenger(passenger,member);
  }
  wss.on("connection", (ws) => {
    let room,
      member,
      count = 0,
      invalidFrames = 0,
      windowStart = Date.now(),
      joined = false,
      lastHorn = 0;
    let pendingResume;
    ws.alive = true;
    let lastRideAt=0, lastContactAt=0, lastCarId=0, awaitFallUntil=0;
    const fail = (message, fatal = false, reason) => {
      send(ws, { type: "error", message, fatal, reason });
      if (fatal) ws.close(1008, "Invalid request");
    };
    ws.nextProbe=0;
    ws.lastFrame={};
    ws.on("pong", data => {
      if(data.toString()==='pace'){
        ws.probeAt=undefined;
        ws.alive=true;
        return;
      }
      ws.alive = true;
      if(member?.socket===ws){member.lastSeen=Date.now();dirty=true}
    });
    const handshake = setTimeout(() => {
      if (!joined) ws.close(1008, "Handshake timeout");
    }, 10000);
    handshake.unref();
    ws.on("message", (bytes, binary) => {
      if (binary) return fail("Mensagem inválida.", true);
      const now = Date.now();
      if (now - windowStart > 1000) {
        windowStart = now;
        count = 0;
      }
      if (++count > 35)
        return fail("Muitas mensagens. Reconecte mais tarde.", true, "rate");
      let message;
      try {
        message = JSON.parse(bytes.toString());
      } catch {
        return fail("Mensagem inválida.", true);
      }
      if (!message || typeof message !== "object")
        return fail("Mensagem inválida.", true);
      if (!joined) {
        if(message.type==='motocrossResult'){
          const {room,day,key}=message;
          const report=async()=>{
            const settled=motocross.result(room,day,key,Date.now());
            if(!settled)return;
            const {user,...result}=settled;
            if(user){
              if(!assistanceCloud?.registerMotocross)return;
              await assistanceCloud.registerMotocross(key,user,room,result);
            }
            return result;
          };
          void report().catch(()=>undefined).then(result=>{send(ws,{type:'motocrossResult',result});ws.close()});
          return;
        }
        const confirming = message.type === "resumeConfirm" && pendingResume;
        if(confirming) message = pendingResume;
        if (
          !["create", "join", "resume", "abandon"].includes(message.type) ||
          message.world !== WORLD
        )
          return fail(
            `Site e servidor em versões diferentes (servidor: ${WORLD}). Atualize Render e Vercel, depois recarregue o jogo.`,
            true,
          );
        const name =
          typeof message.name === "string"
            ? message.name
                .trim()
                .replace(/[\u0000-\u001f\u007f]/g, "")
                .slice(0, 20)
            : "";
        if (!name || !validVehicle(message.vehicleId))
          return fail("Informe seu apelido e uma moto válida.", true);
        if (message.type === "create") {
          if (rooms.size >= maxRooms)
            return fail("Servidor cheio. Tente mais tarde.", true);
          let code;
          do {
            code = randomBytes(4).toString("hex").toUpperCase();
          } while (rooms.has(code));
          if(message.trafficEnabled!==undefined && typeof message.trafficEnabled!=="boolean")
            return fail("Escolha uma opção de tráfego válida.",true);
          if(message.trafficDensity!==undefined&&!isTrafficDensity(message.trafficDensity))
            return fail("Escolha uma densidade de tráfego válida.",true);
          if(message.trafficEnabled===true && trafficEnabled===false)
            return fail("O tráfego está desativado neste servidor. Crie uma sala sem tráfego.",true);
          room = { code, instance:randomBytes(16).toString('hex'), updated: now, trafficEnabled:message.trafficEnabled ?? (trafficEnabled===true),
            trafficDensity:message.trafficDensity??defaultTrafficDensity, members: new Map() };
          rooms.set(code, room);
        } else {
          room = rooms.get(String(message.code || "").toUpperCase());
          if(message.type==='resume' && typeof message.token==='string' && expiredTokens.has(hash(message.token)))
            return fail("O prazo para reconexão expirou.",true,"expired");
          if (!room || (["abandon","resume"].includes(message.type) && message.instance !== room.instance))
            return fail("A sala não está mais disponível.", true, "closed");
          if(room.trafficEnabled && trafficEnabled===false)return fail("O tráfego desta sala está indisponível no servidor.",true);
        }
        let token, previousCredentials;
        if (message.type === "resume" || message.type === "abandon") {
          if (typeof message.token !== "string" || message.token.length !== 64)
            return fail("Reserva de reconexão inválida.", true, "invalid");
          const digest = hash(message.token);
          member = [...room.members.values()].find(
            (p) => p.id===message.id && (p.tokenHash === digest || p.offeredHash === digest),
          );
          if (!member)
            return fail("Reserva de reconexão inválida.", true, "invalid");
          if (message.type === "abandon") {
            releaseCarpool(room,member);
            const previousSocket=member.socket;
            member.socket=null;
            room.members.delete(member.id);
            if (!room.members.size) rooms.delete(room.code);
            releaseTrafficIfEmpty(room);
            persistDeparture(); broadcast(room);
            previousSocket?.close(1000,"Left room");
            ws.close(1000,"Left room");return;
          }
          if (member.socket)
            return fail("A conexão anterior ainda está encerrando. Tente novamente.", true, "busy");
          if (now >= member.offlineAt + reservationMs)
            return fail("O prazo para reconexão expirou.", true, "expired");
          if(!confirming){
            // Keep the old credential usable until the client receives its replacement.
            token=randomBytes(32).toString("hex");
            const {tokenHash,offeredHash}=member;
            member.tokenHash=digest;member.offeredHash=hash(token);
            pendingResume={...message,token};
            dirty=true;
            try { persist(); }
            catch {
              Object.assign(member,{tokenHash,offeredHash});
              return fail("Não foi possível registrar a tentativa. Tente novamente.",true,"busy");
            }
            send(ws,{type:"reservation",instance:room.instance,id:member.id,token,at:now,
              expiresAt:member.offlineAt+reservationMs});
            return;
          }
          token = message.token;
          previousCredentials={tokenHash:member.tokenHash,offeredHash:member.offeredHash};
          member.tokenHash = hash(token);
          delete member.offeredHash;
          member.state = parkedState(member);
          delete member.openHome;
        } else {
          if (room.members.size >= 4)
            return fail("Esta sala já tem quatro viajantes.", true);
          token = randomBytes(32).toString("hex");
          member = {
            id: randomBytes(8).toString("hex"),
            tokenHash: hash(token),
            name,
            offlineAt: 0,
            state: {
              vehicleId: message.vehicleId,
              x: -310,
              z: room.members.size * 3,
              y: 0,
              heading: Math.PI,
              speed: 0,
              pitch: 0,
              lean: 0,
              steer: 0,
              gear: 1,
              rpm: 1400,
              braking: false,
              drifting: false,
              fallen: false,
              petUnlocked: false,
              revMatchSequence: 0,
              sequence: -1,
            },
          };
          room.members.set(member.id, member);
        }
        member.couriers=[];
        member.state.hornHeld = false;
        member.returnState = member.state;
        member.trackedAt = member.lastSeen = now;
        member.travelBudget = 22;
        member.walkBudget = 3;
        member.socket = ws;
        member.supportsJacket=message.expeditionJacket===true;
        assistance.init(member,message);
        if(!confirming)member.offlineAt = 0;
        room.updated = now;
        joined = true;
        clearTimeout(handshake);
        dirty = true;
        // Persist session credentials before acknowledging admission, so reconnects survive a restart.
        try {
          persist();
        } catch {
          member.socket = null;
          if (previousCredentials) Object.assign(member,previousCredentials);
          else room.members.delete(member.id);
          return fail("Não foi possível salvar a sala.", true);
        }
        // Do not start the client's 10 Hz stream while the first room is
        // synchronously decoding the lane graph. Queued samples arrive in a burst.
        if(room.trafficEnabled){
          if(!room.traffic){
            const preset=trafficDensities[room.trafficDensity].regionLimit;
            const regionLimit=Math.min(preset,trafficDriving.regionLimit??preset);
            room.traffic=new RoomTraffic(Math.max(0,Math.min(4*preset,Math.floor(trafficLimit)||0)),{...trafficDriving,regionLimit});
          }
          room.contacts??=new TrafficContacts();
          activateTraffic(room);
        }
        send(ws, {
          type: "welcome",speedVersion,campVersion:1,campReceipt:member.campReceipt,
          appearanceVersion: 2,
          customMirrors: true,
          expeditionJacket: true,
          carrierVersion:2,
          motocrossVersion: 1,
          motocrossTiming: motocrossTimingVersion,
          cloudMotocross: !!assistanceCloud?.registerMotocross,
          assistanceVersion,
          cloudAssistance:!!assistanceCloud,
          code: room.code,
          instance: room.instance,
          at: now,
          reservationMs,
          checkpoint: message.type==='resume' ? member.checkpoint : undefined,
          id: member.id,
          token,
          world: WORLD,
          trafficEnabled: room.trafficEnabled,
          trafficDensity: room.trafficDensity,
          state: compatibleJacket(member.state,member.supportsJacket),
          parking:fleets(room),
        });
        if(room.trafficEnabled)send(ws,room.traffic.packet());
        broadcast(room);
        if(!confirming)assistance.redeliver(member);
        return;
      }
      if (member.socket !== ws) return;
      if (member.offlineAt && message.type !== "leave") {
        if (now >= member.offlineAt + reservationMs)
          return fail("O prazo para reconexão expirou.",true,"expired");
        if (message.type !== "resumeReady") return;
        const offlineAt=member.offlineAt;
        restoreParking(room,member);
        member.offlineAt=0;dirty=true;
        try {persist()} catch {
          member.offlineAt=offlineAt;
          return fail("Não foi possível confirmar a reconexão. Tente novamente.",true,"busy");
        }
        send(ws,{type:"resumed",parking:fleets(room),haul:member.haul,state:compatibleJacket(member.state,member.supportsJacket)});broadcast(room);assistance.redeliver(member);return;
      }
      if(message.type==='camp'){
        const result=campCommand(room,member,message,now,()=>{dirty=true;persist()});
        if(result){
          send(ws,{type:'campResult',...result});
          if(!result.error)broadcast(room);
        }
        return;
      }
      if(message.type==='bikeLoan'){
        if(message.action==='ack'){returning.delete(member);return}
        if(message.action==='return'){
          if(loans.get(member)?.driver===member)finishLoan(member);
          return;
        }
        const owner=room.members.get(message.owner),w=member.state.walker;
        if(message.action!=='take'||!owner||owner===member||!canBorrow(owner)||
          !w||w.blend<.99||w.hold>.05||member.state.fallen||member.passengerOf||
          schoolBikes.has(member)||loans.has(member)||returning.has(member)||
          [...room.members.values()].some(p=>p.passengerOf===member.id||p.passengerOf===owner.id)||
          Math.hypot(w.x-owner.state.x,w.z-owner.state.z)>1.55||Math.abs(w.y-owner.state.y)>.8){
          send(ws,{type:'carpoolResult',message:'Aproxime-se de uma moto livre com o motor ligado.'});return;
        }
        assistance.suspend(room,member);assistance.suspend(room,owner);
        const state={...owner.state,walker:undefined,sequence:member.state.sequence};
        const loan={driver:member,owner,state,returnState:state,trackedAt:now,fuel:owner.checkpoint?.fuel,
          started:now,key:randomBytes(8).toString('hex')};
        loans.set(owner,loan);loans.set(member,loan);
        send(owner.socket,{type:'bikeLoan',action:'lent',name:member.name});
        send(ws,{type:'bikeLoan',action:'start',state,name:owner.name,key:loan.key,owner:owner.id,fuel:loan.fuel});
        broadcast(room);return;
      }
      if(loans.has(member)&&['parking','assist','carpool','motocrossEnter','motocrossLap'].includes(message.type)){
        send(ws,{type:'carpoolResult',message:'Aguarde a devolução da moto.'});return;
      }
      if(message.type==='motocrossEnter'){
        const {key,token,account}=message;
        const register=async()=>{
          let user;
          if(account===true){
            if(!assistanceCloud?.registerMotocross||typeof token!=='string'||token.length>3072)return false;
            user=await assistanceCloud.authorize(token);
            if(!user)return false;
          }
          if(member.socket!==ws||member.offlineAt)return false;
          const accepted=motocross.enter(room,member,key,Date.now(),user);
          if(accepted)persistDeparture();
          return accepted;
        };
        void register().catch(()=>false).then(accepted=>send(ws,{type:'motocrossEntered',accepted}));
        return;
      }
      if(message.type==='motocrossLap'){
        if(motocross.lap(room,member,message.ms,Date.now())){persistDeparture();broadcast(room)}
        return;
      }
      if(message.type==='assist'){assistance.command(room,member,message,now);return}
      if(message.type==='impound'){
        if(!Array.isArray(message.ids)||!message.ids.every(validVehicle))return;
        const ids=new Set(message.ids);
        member.parked=member.parked?.filter(v=>!ids.has(v.id));
        member.bed=normalizeBed(member.bed?.filter(v=>v.passenger||!ids.has(v.id)));
        if(ids.has(member.state.vehicleId)&&!member.stored){
          releaseCarpool(room,member);
          member.stored=true;
          const s=member.state;
          s.speed=s.rpm=0;
          s.walker??={x:s.x,y:s.y,z:s.z,heading:s.heading,blend:1,side:1,phase:0,stride:0,hold:0};
          member.returnState=s;
        }
        persistDeparture();broadcast(room);
        return;
      }
      if(message.type==='parkingAck'){
        if(member.haul?.key===message.key){delete member.haul;dirty=true}
        return;
      }
      if(message.type==='parking'){
        let error;
        try{parkingCommand(room,member,message,validVehicle,()=>{dirty=true;persist()})}
        catch(e){error=e.message}
        send(ws,{type:'parkingResult',request:message.request,error,parking:fleets(room),haul:member.haul});
        if(!error)broadcast(room);
        return;
      }
      if (message.type === "rideCheckpoint") {
        if(member.state===member.returnState){
          const value=checkpoint(message.checkpoint);
          if(value){member.checkpoint=value;dirty=true}
        }
        return;
      }
      if (message.type === "leave") {
        assistance.leave(room,member);
        releaseCarpool(room,member);
        room.members.delete(member.id);
        member.socket = null;
        releaseTrafficIfEmpty(room);
        if (!room.members.size) rooms.delete(room.code);
        persistDeparture();
        broadcast(room);
        ws.close(1000, "Left room");
        return;
      }
      if(message.type==='carpool'){
        const answer=text=>send(ws,{type:'carpoolResult',message:text});
        if(message.action==='leave'){
          if(!member.passengerOf)return;
          const driver=room.members.get(member.passengerOf);
          if(driver&&Math.abs(driver.state.speed)>1)return answer('Espere a moto parar para descer da garupa.');
          dropPassenger(member,driver);
        }else if(message.action==='board'){
          const driver=room.members.get(message.driverId),walker=member.state.walker;
          if(member.passengerOf||member.state.fallen||!walker||walker.blend<.9||walker.hold>.1)return answer('Desça da sua moto para pegar carona.');
          if(!driver?.socket||loans.has(driver)||schoolBikes.has(driver)||schoolBikes.has(member)||driver===member||driver.passengerOf||driver.state.walker||driver.state.fallen||
            driver.state.vehicleId==='caloi'||Math.abs(driver.state.speed)>1||driver.state.burnoutSpeed>.2||
            Math.hypot(driver.state.x-walker.x,driver.state.z-walker.z)>2.8||Math.abs(driver.state.y-walker.y)>1.5)
            return answer('Chegue perto da moto parada do seu amigo.');
          if([...room.members.values()].some(p=>p.passengerOf===driver.id))return answer('A garupa já está ocupada.');
          if(message.carry===true){
            const s=member.state;
            if(driver.state.vehicleId!=='saveiro'||driver.bed?.length>=bedCapacity||member.stored||s.vehicleId==='saveiro'||
               Math.abs(s.speed)>.2||Math.hypot(s.x-driver.state.x,s.z-driver.state.z)>7||Math.abs(s.y-driver.state.y)>1.5)
              return answer('Aproxime a moto da Saveiro com a caçamba livre.');
            driver.bed=[...(driver.bed??[]),{id:s.vehicleId,color:s.color,registration:s.registration,passenger:true}];
            member.inBed=true;
          }
          member.passengerOf=driver.id;
        }else return;
        broadcast(room);
        return;
      }
      if (message.type === "roadEvent") {
        const e = message.event,
          c = roadConfig;
        if (
          !e ||
          !["log", "closure", "rocks", "slide", "sand", "animals", "tree", "accident"].includes(e.kind) ||
          !finite(e.x, -39970, 39970) ||
          !finite(e.z, -39970, 39970) ||
          !finite(e.angle, -Math.PI, Math.PI)
        )
          return;
        const guarded=['closure','animals','tree','accident'].includes(e.kind);
        if(guarded&&e.width!==undefined&&!finite(e.width,5,12))return;
        const region =
          Math.floor(e.x / c.regionSize) + "," + Math.floor(e.z / c.regionSize);
        const events = roomRoads(room, now),
          cooldowns = (room.roadCooldowns ??= new Map());
        for (const [key, end] of cooldowns)
          if (end <= now) cooldowns.delete(key);
        if (
          events.length >= c.max ||
          now < (room.nextRoad ?? 0) ||
          cooldowns.has(region) ||
          Math.hypot(e.x - member.state.x, e.z - member.state.z) >
            c.spawnRange + 10
        )
          return;
        if (
          [...room.members.values()].some(
            (p) => {
              const position=guarded?(p.state.walker??p.state):p.state;
              return p.socket&&Math.hypot(e.x-position.x,e.z-position.z)<c.minDistance;
            },
          )
        )
          return;
        if(room.traffic?.cars.some(car=>
          Math.hypot(car.x-e.x,car.z-e.z)<c.closureTrafficClearance))return;
        events.push({
          kind: e.kind,
          x: e.x,
          z: e.z,
          angle: e.angle,
          region,
          ...(guarded&&e.width!==undefined?{width:e.width}:{}),
          until: now + 1000 * (c.lifetime + Math.random() * c.extraLifetime),
        });
        cooldowns.set(region, now + c.regionCooldown * 1000);
        room.nextRoad =
          now + (c.interval + Math.random() * c.intervalJitter) * 1000;
        broadcast(room);
        return;
      }
      if (message.type === "horn" && typeof message.active === "boolean") {
        if (member.state.hornHeld !== message.active) {
          member.state.hornHeld = message.active;
          broadcast(room);
        }
        return;
      }
      if (message.type === "horn") {
        if (now - lastHorn < 400) return;
        lastHorn = now;
        for (const p of room.members.values())
          if (p.id !== member.id)
            send(p.socket, { type: "horn", id: member.id });
        return;
      }
      if(message.type==='couriers'){
        const list=message.list;
        if(room.trafficEnabled&&Array.isArray(list)&&list.length<=2&&list.every(r=>validDelivery(r,validVehicle))&&
           new Set(list.map(r=>r.rider.bike)).size===list.length&&new Set(list.map(r=>r.id)).size===list.length)member.couriers=list;
        return;
      }
      if (message.type !== "state") {
        console.warn(
          "[MULTIPLAYER] Tipo de mensagem desconhecido:",
          message.type,
        );
        return fail("Estado inválido.", true);
      }

      // A single bad pose must never revoke a healthy connection. Discard it
      // before touching the authoritative position, checkpoint or sequence.
      if (!validState(message.state)) {
        if(++invalidFrames===1)return fail("Estado inválido.");
        if(invalidFrames>=5)return fail("Estado inválido.",true);
        return;
      }
      invalidFrames=0;
      ws.alive=true;
      const state = message.state;
      const loan=loans.get(member);
      if(returning.has(member)||message.loanKey!==(loan?.driver===member?loan.key:undefined))return;
      const current=loan?.driver===member?loan.state:schoolBikes.get(member)??member.state;
      if (state.sequence <= current.sequence) return;
      if(loan?.owner===member){
        if(state.walker){
          member.state={...member.state,walker:state.walker,sequence:state.sequence};
          trackReturnPoint(member,member.state,now);
        }
        return;
      }
      if(loan&&(state.vehicleId!==loan.owner.state.vehicleId||state.schoolBike))return;
      const lesson=state.schoolBike===true;
      if(lesson&&(state.vehicleId!=='cg150'||state.walker||member.passengerOf||
        Math.abs(state.x+17660)>25||state.z< -8018||state.z> -7872))return;
      if(member.passengerOf&&!state.walker)return;
      if(member.bed&&state.vehicleId!=='saveiro'||member.inBed&&state.vehicleId!==member.state.vehicleId)return;
      if(blockedBay(room,member,state)){
        send(ws,{type:'bayBlocked',x:member.state.x,z:member.state.z});
        return;
      }
      if(!loan&&!lesson&&(member.stored&&!state.walker||member.parked?.some(v=>v.id===state.vehicleId)&&!member.stored))return;
      if(!loan&&!member.stored&&member.parked?.length&&member.state.vehicleId!==state.vehicleId&&state.walker)return;
      if(awaitFallUntil>now && !state.fallen)return;
      if(state.fallen)awaitFallUntil=0;
      // Compare against the car frame the rider actually saw, within the recent server history.
      const rideAt=Number.isFinite(message.at)?Math.max(lastRideAt,now-300,Math.min(now,message.at)):now;
      const hit=!lesson&&room.contacts?.detect(current,state,lastRideAt,rideAt);
      lastRideAt=rideAt;
      if(hit){
        const fresh=hit.carId!==lastCarId || now-lastContactAt>450;
        const fall=fresh && hit.fallen && state.vehicleId!=='saveiro';
        const speed=Math.max(-reverseLimit(state.vehicleId),Math.min(Math.max(0,state.speed),hit.vx*Math.sin(state.heading)+hit.vz*Math.cos(state.heading)));
        const event={type:'trafficImpact',id:++room.contacts.sequence,playerId:member.id,
          carId:hit.carId,kind:hit.kind,intensity:hit.intensity,fallen:fall,
          x:hit.x,z:hit.z,nx:hit.nx,nz:hit.nz,vx:hit.vx,vz:hit.vz,speed};
        if(fresh || fall){
          for(const p of room.members.values())send(p.socket,event);
        }else send(ws,{...event,type:'trafficCorrection'});
        state.x=hit.x;state.z=hit.z;state.speed=speed;state.fallen=fall;
        if(fall)awaitFallUntil=now+1500;
        lastContactAt=now;lastCarId=hit.carId;
      }
      const previous=member.state;
      const leftMotorcycle=state.walker||state.fallen||state.vehicleId!==previous.vehicleId||
        Math.hypot(state.x-previous.x,state.z-previous.z)>35;
      if(leftMotorcycle)for(const passenger of room.members.values())
        if(passenger.passengerOf===member.id)dropPassenger(passenger,member);
      member.homeKeys=(state.homeKeys??1)|1;
      member.openHome=state.openHome;
      member.patrolId=state.patrolId;
      member.patrolAt=Date.now();
      member.state = {
        crash: state.crash,
        mechanical:state.mechanical&&Object.fromEntries(symptomFields.map(key=>[key,state.mechanical[key]])),
        gaze: state.gaze && {yaw:state.gaze.yaw,pitch:state.gaze.pitch},
        pose: state.pose && {
          stand: state.pose.stand,
          rise: state.pose.rise,
          sideLean: state.pose.sideLean,
          brace: state.pose.brace,
          absorption: state.pose.absorption,
        },
        walker: state.walker,
        frontCompression: state.frontCompression ?? 0,
        rearCompression: state.rearCompression ?? 0,
        frontWheelSpeed: state.frontWheelSpeed ?? state.speed,
        rearWheelSpeed: state.rearWheelSpeed ?? state.speed,
        airborne: state.airborne ?? false,
        verticalVelocity: state.verticalVelocity ?? 0,
        landingImpact: state.landingImpact ?? 0,
        hornHeld: member.state.hornHeld,
        cargo: state.cargo === true,
        clothingDirt: state.clothingDirt ?? 0,
        finish: state.finish, rimColor: state.rimColor, boxColor: state.boxColor,
        mirrors:state.mirrors,kit:state.kit,
        registration:state.registration,
        dirt: state.dirt ?? 0,
        fullFace: state.trailHelmet || state.jetHelmet ? false : state.fullFace ?? member.state.fullFace ?? false,
        trailHelmet: state.fullFace || state.jetHelmet ? false : state.trailHelmet ?? member.state.trailHelmet ?? false,
        stormHelmet: state.stormHelmet === true,
        jetHelmet: state.fullFace || state.trailHelmet ? false : state.jetHelmet ?? member.state.jetHelmet ?? false,
        riderColors: state.riderColors ?? member.state.riderColors ?? {},
        parts: state.parts ?? member.state.parts ?? {},
        outfit: state.outfit ?? member.state.outfit ?? 'original',
        skinTone: state.skinTone ?? member.state.skinTone ?? 1,
        femaleRider: state.femaleRider ?? member.state.femaleRider ?? false,
        highBeam: state.highBeam ?? member.state.highBeam ?? false,
        headlightOn: state.headlightOn ?? member.state.headlightOn,
        drifting: state.drifting ?? false,
        burnoutSpeed: state.burnoutSpeed ?? 0,
        vehicleId: state.vehicleId,
        color: state.color,
        bodyLean: state.bodyLean ?? 0,
        wheelie: state.wheelie ?? 0,
        fallen: state.fallen ?? member.state.fallen ?? false,
        clutchLever: state.clutchLever,
        frontBrake: state.frontBrake,
        braking:
          state.braking ??
          (state.brake === undefined
            ? current.braking
            : state.brake > 0.05),
        petUnlocked: state.petUnlocked ?? member.state.petUnlocked ?? false,
        revMatchSequence:
          state.revMatchSequence ?? member.state.revMatchSequence ?? 0,
        gear: state.gear ?? member.state.gear,
        rpm: state.rpm ?? member.state.rpm,
        x: state.x,
        y: state.y,
        z: state.z,
        heading: state.heading,
        speed: state.speed,
        pitch: state.pitch,
        lean: state.lean,
        steer: state.steer,
        barAngle: state.barAngle,
        sequence: state.sequence,
      };
      room.updated = now;
      member.lastSeen = now;
      if(loan){
        loan.state=member.state;
        member.state=previous;
        trackReturnPoint(loan,loan.state,now);
        // A remote player cannot empty a tank in a single forged frame.
        if(loan.fuel!==undefined&&Number.isFinite(message.loanFuel)&&message.loanFuel>=0){
          const floor=loan.owner.checkpoint.fuel-(now-loan.started)*.0001;
          loan.fuel=Math.min(loan.fuel,Math.max(floor,message.loanFuel));
        }
        if(state.fallen||message.loanDone&&state.walker?.blend===1&&Math.abs(state.speed)<=.12)finishLoan(member);
        return;
      }
      if(message.loanReady===true&&!lesson)available.add(member);else available.delete(member);
      if(lesson){
        assistance.suspend(room,member);
        member.state.schoolBike=true;
        schoolBikes.set(member,member.state);
        member.state=previous;
        return;
      }
      schoolBikes.delete(member);
      trackReturnPoint(member, member.state, now);
      if(member.returnState===member.state)assistance.frame(member,message.assistance,now);
      if (message.checkpoint !== undefined && member.returnState === member.state)
        member.checkpoint = checkpoint(message.checkpoint);
      dirty = true;
    });
    ws.on("close", () => {
      clearTimeout(handshake);
      if (member?.socket === ws) {
        assistance.leave(room,member);
        schoolBikes.delete(member);
        releaseCarpool(room,member);
        member.socket = null;
        releaseTrafficIfEmpty(room);
        member.offlineAt ||= Date.now();
        delete member.openHome;
        member.state = parkedState(member);
        member.state.speed = 0;
        member.state.bodyLean = 0;
        member.state.wheelie = 0;
        member.state.braking = false;
        member.state.hornHeld = false;
        member.state.drifting = false;
        member.state.burnoutSpeed = 0;
        dirty = true;
        broadcast(room);
      }
    });
    ws.on("error", () => {});
  });
  const tick = setInterval(() => {
    for (const room of rooms.values()) {assistance.tick(room,Date.now());broadcast(room,true)}
  }, 100);
  tick.unref();
  const activeTrafficRooms=new Set();
  let trafficTick;
  function releaseTrafficIfEmpty(room){
    if(!activeTrafficRooms.has(room)||[...room.members.values()].some(p=>p.socket))return;
    activeTrafficRooms.delete(room);
    if(!activeTrafficRooms.size){clearInterval(trafficTick);trafficTick=undefined;}
  }
  function activateTraffic(room){
    activeTrafficRooms.add(room);
    if(!trafficTick){
      trafficTick=setInterval(updateTraffic,1000/Math.max(1,Math.min(20,trafficHz)));
      trafficTick.unref();
    }
  }
  function updateTraffic(){
    for(const room of activeTrafficRooms){
      const online=[...room.members.values()].filter(p=>p.socket&&!p.offlineAt);
      if(!online.length)continue;
      const now=Date.now(),players=online.map(p=>({...p.state,trafficPlayerId:p.id,
        patrolId:!p.passengerOf&&now-p.patrolAt<1000?p.patrolId:undefined}));
      const bikes=players.concat(online.flatMap(p=>(p.couriers??[]).map(c=>courierTraffic(c,p.id))));
      room.traffic.step(players,now,undefined,bikes,roomRoads(room,now));
      room.contacts.record(room.traffic.cars,room.traffic.last);
      const packet=room.traffic.packet();
      if(online.some(p=>p.couriers?.length))shareDeliveries(packet,online);
      for(const p of online)stream(p.socket,packet);
    }
  }
  const maintenance = setInterval(() => {
    const now = Date.now();
    for(const [digest,until] of expiredTokens)if(now>=until)expiredTokens.delete(digest);
    for (const room of rooms.values()) {
      for (const p of room.members.values())
        if (p.offlineAt && now >= p.offlineAt + reservationMs) {
          for(const digest of [p.tokenHash,p.offeredHash])if(digest)expiredTokens.set(digest,now+reservationMs);
          if(p.socket){
            send(p.socket,{type:"error",fatal:true,reason:"expired",message:"O prazo para reconexão expirou."});
            p.socket.close(1008,"Reservation expired");p.socket=null;
          }
          room.members.delete(p.id);
          releaseTrafficIfEmpty(room);
          dirty = true;
        }
      if (!room.members.size) {
        rooms.delete(room.code);
        dirty = true;
      }
    }
    if(dirty)persistDeparture();
  }, 1000);
  maintenance.unref();
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) {
        ws.terminate();
        continue;
      }
      ws.alive = false;
      ws.ping();
    }
  }, 15000);
  heartbeat.unref();
  return {
    server,
    wss,
    rooms,
    closeRoom(code) {
      const room=rooms.get(code);
      if (!room) return;
      rooms.delete(code);
      for (const p of room.members.values()) {
        send(p.socket,{type:"error",fatal:true,reason:"closed",message:"A sala não está mais disponível."});
        p.socket?.close(1000,"Room closed");
        p.socket=null;
      }
      releaseTrafficIfEmpty(room);
      persistDeparture();
    },
    listen: (port = 8787, host = "127.0.0.1") =>
      new Promise((resolve) =>
        server.listen(port, host, () => resolve(server.address())),
      ),
    close: async () => {
      clearInterval(tick);
      clearInterval(trafficTick);
      clearInterval(maintenance);
      clearInterval(heartbeat);
      for (const room of rooms.values()) for (const p of room.members.values())
        if (p.socket) {releaseCarpool(room,p);p.offlineAt ||= Date.now();p.state=parkedState(p);p.socket=null}
      for (const ws of wss.clients) ws.terminate();
      dirty = true;
      persist();
      await new Promise((resolve) => server.close(resolve));
      wss.close();
    },
  };
}
