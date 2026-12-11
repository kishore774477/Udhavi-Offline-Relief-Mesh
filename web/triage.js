// Mirrors udhavi/triage.py's scoring formula exactly -- runs entirely
// client-side so triage keeps working with zero network at all, which
// is the whole point of an offline-first relief app.
const RESOURCE_BASE_WEIGHT = { medical: 40, water: 25, food: 20, shelter: 20, supplies: 10 };

function computePriority(request) {
  const medicalUrgency = request.medical_urgency || 0;
  const peopleAffected = request.people_affected || 1;
  const hoursSince = request.hours_since_request || 0;
  const resourceType = request.resource_type || 'supplies';

  const base = RESOURCE_BASE_WEIGHT[resourceType] ?? 10;
  const urgencyComponent = medicalUrgency * 15;
  const scaleComponent = Math.min(20, peopleAffected * 0.5);
  const agingComponent = Math.min(15, hoursSince * 1.5);

  let score = base + urgencyComponent + scaleComponent + agingComponent;
  score = Math.max(0, Math.min(100, Math.round(score * 10) / 10));

  let tier;
  if (score >= 70) tier = 'critical';
  else if (score >= 45) tier = 'high';
  else if (score >= 25) tier = 'medium';
  else tier = 'low';

  return { score, tier };
}
