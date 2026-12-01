export function driverNextAction(status) {
  return {ACCEPTED:{status:'ARRIVED',label:'Cheguei ao local'},ARRIVED:{status:'IN_PROGRESS',label:'Iniciar corrida'},IN_PROGRESS:{status:'COMPLETED',label:'Finalizar corrida'}}[status]||null;
}
export function driverOverview(user,rides,transactions) {
  const own=rides.filter(ride=>ride.driverId===user.id);
  return {
    completed:own.filter(ride=>ride.status==='COMPLETED').length,
    active:own.find(ride=>!['COMPLETED','CANCELLED'].includes(ride.status))||null,
    balance:transactions.filter(item=>!item.driverId||item.driverId===user.id).reduce((sum,item)=>sum+item.netCents,0),
    status:!user.approved?'Em análise':user.online?'Você está online':'Você está offline',
  };
}
export function canAcceptOffer(user,ride,active) {
  return user.role==='driver'&&!!user.approved&&!!user.online&&!active&&ride.status==='SEARCHING'&&!ride.driverId;
}
