export const freightEconomy = {
  globalMultiplier: 0.70,
  perKm: 140,
  minimumPay: 175,
  loadBonusPerUnit: 8,
  estimatedCruiseKmh: 40,
  timeAllowancePerHour: 1000,
  difficultyBonus: 0.10,
  qualityBonuses: {
    noFalls: 0.05,
    noSignificantDamage: 0.05,
    onTime: 0.05,
  },
  maxQualityBonus: 0.25,
  significantDamageThreshold: 10,
  estimatedThrottle: 0.55,
  estimatedRpmRatio: 0.65,
  estimatedSpeedRatio: 0.45,
  estimatedBrakeInput: 0.25,
  estimatedDirtShare: 0.30,
} as const;

export const resaleEconomy = {
  mileageDepreciation: [
    { km: 0, depreciation: 0.15 },
    { km: 100, depreciation: 0.20 },
    { km: 500, depreciation: 0.25 },
    { km: 1000, depreciation: 0.30 },
    { km: 2500, depreciation: 0.40 },
    { km: 5000, depreciation: 0.50 },
    { km: 10000, depreciation: 0.60 },
  ],
  conservationFloor: 0.50,
} as const;
