export function createOfferTracker() {
  let userId;
  const seen=new Set();
  return {
    update(state) {
      const user=state?.user;
      if(user?.id!==userId) {userId=user?.id;seen.clear();}
      if(!user||user.role!=='driver'||!user.approved||!user.online) return [];
      if(state.rides.some(ride=>ride.driverId===user.id&&!['COMPLETED','CANCELLED'].includes(ride.status))) return [];
      const fresh=state.rides.filter(ride=>ride.status==='SEARCHING'&&!seen.has(ride.id));
      for(const ride of fresh) seen.add(ride.id);
      while(seen.size>500) seen.delete(seen.values().next().value);
      return fresh;
    },
  };
}
export function isRideNotification(data) {
  return data?.type==='ride_offer'&&typeof data.rideId==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.rideId);
}
