export const assistanceVersion=1;
export const jumpDuration=5000;
export const jumpCooldown=120000;
export const assistanceRequestExpiry=15000;
export const assistanceRequestLimit=3;
export const boostSpeed=9.5/3.6;
export const receiptId=value=>typeof value==='string'&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
export const symptomFields=['crank','roughness','misfire','lightStrength'];
export const validSymptoms=value=>value===undefined||!!value&&
 Object.keys(value).length===symptomFields.length&&
 symptomFields.every(field=>Number.isFinite(value[field])&&value[field]>=0&&value[field]<=1);
export const manualClutchModels=new Set(['urban','gsx750','r15','xj6','harley','ktm450','yz450f','crf450r','sahara','cg150','twister','r1200gs','africaTwin','xt660r','saveiro','tiger660','tiger800']);
