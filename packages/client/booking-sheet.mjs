export function sheetStops(height,top=0,bottom=0) {
  const expanded=Math.min(top+82,Math.max(0,height-220));
  const peek=Math.max(expanded,height-bottom-112);
  const preview=Math.max(expanded,Math.min(peek,height-bottom-322));
  return {expanded,preview,peek};
}
export function releaseSheet(position,velocity,stops) {
  const points=[...new Set([stops.expanded,stops.preview,stops.peek])].sort((a,b)=>a-b);
  if(velocity>0.45) return points.find(point=>point>position+12)??points.at(-1);
  if(velocity< -0.45) return [...points].reverse().find(point=>point<position-12)??points[0];
  return points.reduce((best,point)=>Math.abs(point-position)<Math.abs(best-position)?point:best,points[0]);
}
export function recentRideDestinations(rides,userId) {
  const seen=new Set();
  return rides.filter(ride=>ride.passengerId===userId&&ride.destination).flatMap(ride=>{
    const point=ride.destination,key=`${point.lat.toFixed(5)}:${point.lng.toFixed(5)}`;
    if(seen.has(key)) return [];
    seen.add(key);return [point];
  }).slice(0,3);
}
