import {useRef,useState} from 'react';
import type {ComponentRef} from 'react';
import {Alert,Animated,Linking,Modal,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {router} from 'expo-router';
import {money,statuses,useSession} from '../lib/session';
import type {Ride} from '../lib/session';
import {useMapSheet} from '../lib/useMapSheet';
import {canAcceptOffer,driverNextAction,driverOverview} from '../../../../packages/client/driver-home.mjs';
import {mobilityStyles as s} from './mobility-styles';
import {TripMap} from './TripMap';
import {BackgroundLocationSettings,useDriverLocation} from './DriverLocationProvider';
import {PushSettings} from './PushSettings';

type Props={active:Ride|undefined;encodedPolyline?:string;routeError?:string;gpsEnabled:boolean;locationMessage:string;locating:boolean;toggleOnline:()=>Promise<void>;updateGps:()=>Promise<void>};

export function DriverHome(props:Props) {
  const {state,busy,error,syncStatus}=useSession();
  const user=state!.user;
  const {enabled:backgroundGps}=useDriverLocation();
  const overview=driverOverview(user,state!.rides,state!.transactions);
  const calls=state!.rides.filter(ride=>ride.status==='SEARCHING');
  const history=state!.rides.filter(ride=>ride.driverId===user.id).slice(0,5);
  const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
  const [map,setMap]=useState<{open:boolean;selectedId:string|null}>({open:false,selectedId:null});
  const [preferences,setPreferences]=useState(false);
  function openMap(id?:string) {setMap({open:true,selectedId:id||null});}
  return <SafeAreaView style={s.home} edges={['top','left','right']}>
    <ScrollView ref={scroll} contentContainerStyle={s.homeContent} showsVerticalScrollIndicator={false}>
      <View style={s.header}><Text style={s.wordmark}>mobilidade<Text style={s.brandDot}>.</Text></Text><Pressable accessibilityRole="button" accessibilityLabel="Abrir minha conta" onPress={()=>router.push('/profile')} style={s.avatar}><Text style={s.avatarText}>{user.name.trim().slice(0,1).toUpperCase()}</Text></Pressable></View>
      <View style={d.intro}><Text style={s.greeting}>Olá, {user.name.split(' ')[0]}.</Text><View style={[d.status,user.online&&user.approved&&d.statusOnline]}><View style={[d.dot,user.online&&user.approved&&d.dotOnline]}/><Text style={d.statusText}>{overview.status}</Text></View></View>
      <Text style={s.headline}>{props.active?'Sua viagem,\nem movimento.':user.approved?'Você dirige.\nA cidade acontece.':'Vamos preparar\nseu próximo caminho.'}</Text>
      <View style={s.hero}>
        <View style={s.heroCopy}><Text style={s.heroTag}>ESPAÇO DO MOTORISTA</Text><Text style={s.heroTitle}>{!user.approved?'Seu cadastro\nestá em análise.':user.online?'Tudo pronto para\nnovos caminhos.':'Seu tempo.\nSua próxima viagem.'}</Text>
          <Pressable accessibilityRole="button" disabled={busy||props.locating} onPress={()=>{if(!user.approved)router.push('/profile');else void props.toggleOnline();}} style={[d.availability,(busy||props.locating)&&s.disabled]}><Text style={[s.confirmText,{fontSize:13,flexShrink:1}]}>{props.locating?'Obtendo localização…':!user.approved?'Ver meus documentos':user.online?'Ficar offline':'Ficar disponível'}</Text><Text style={s.confirmArrow}>↗</Text></Pressable>
        </View>
        <View style={s.carScene} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><View style={s.sceneCircle}/><View style={s.carRoof}/><View style={s.carWindow}/><View style={s.carBody}/><View style={s.carLight}/><View style={[s.wheel,{left:8}]}/><View style={[s.wheel,{right:8}]}/><View style={s.road}/></View>
      </View>
      {!user.approved&&<Text style={d.help}>Envie a CNH e o CRLV pelo seu perfil e aguarde a liberação da administração para receber corridas.</Text>}
      {!!props.locationMessage&&<Text accessibilityRole="status" style={d.help}>{props.locationMessage}</Text>}
      {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      {props.active&&<Pressable accessibilityRole="button" accessibilityLabel="Abrir acompanhamento da corrida atual" style={d.activeCard} onPress={()=>openMap(props.active!.id)}><View style={d.activeTop}><Text style={d.activeLabel}>SUA CORRIDA</Text><Text style={d.activeState}>{statuses[props.active.status]}</Text></View><Text numberOfLines={2} style={d.activeTitle}>{props.active.destination.label.split(',')[0]}</Text><View style={d.activeBottom}><Text style={d.activeFare}>{money(props.active.fareCents)}</Text><Text style={d.activeLink}>Abrir acompanhamento ↗</Text></View></Pressable>}
      <Pressable accessibilityRole="button" onPress={()=>openMap()} style={[s.searchBar,d.callsEntry]}><Text style={s.searchIcon}>⌖</Text><View style={s.recentCopy}><Text style={d.callsTitle}>Chamadas próximas</Text><Text style={s.small}>{calls.length?`${calls.length} ${calls.length===1?'chamada disponível':'chamadas disponíveis'}`:user.online?'Acompanhe as novas solicitações':'Explore sua área de operação'}</Text></View><View style={s.searchArrow}><Text style={s.arrow}>↗</Text></View></Pressable>
      <View style={d.metrics}><View style={d.metric}><Text style={s.caption}>SALDO SIMULADO</Text><Text style={d.metricValue}>{money(overview.balance)}</Text><Text style={s.small}>Acumulado na carteira</Text></View><View style={d.metric}><Text style={s.caption}>VIAGENS CONCLUÍDAS</Text><Text style={d.metricValue}>{overview.completed}</Text><Text style={s.small}>No seu histórico</Text></View></View>
      <View style={s.sectionHeader}><Text style={s.sectionTitle}>Seu trabalho, conectado</Text><Text style={s.caption}>ATALHOS</Text></View>
      <Shortcut symbol="↗" title="Minha carteira" subtitle="Valores, taxas e descontos" onPress={()=>router.push('/wallet')}/>
      <Shortcut symbol="▤" title="Meus documentos" subtitle="CNH, CRLV e análise do cadastro" onPress={()=>router.push('/profile')}/>
      <Shortcut symbol="⌖" title="Localização e avisos" subtitle={backgroundGps?'GPS em segundo plano ativo':props.gpsEnabled&&user.online?'GPS em primeiro plano ativo':'Configure o acompanhamento e as chamadas'} onPress={()=>setPreferences(value=>!value)}/>
      {preferences&&<View style={d.preferences}>
        <Text style={s.sectionTitle}>Preferências de trabalho</Text>
        <Pressable accessibilityRole="button" disabled={busy||props.locating||!user.online||!user.approved||backgroundGps} onPress={()=>void props.updateGps()} style={[d.secondary,(!user.online||!user.approved||backgroundGps||busy||props.locating)&&s.disabled]}><Text style={s.retryText}>{props.gpsEnabled?'Atualizar minha localização':'Ativar GPS em primeiro plano'}</Text></Pressable>
        <BackgroundLocationSettings/><PushSettings/>
      </View>}
      {!!history.length&&<View style={s.history}><Text style={s.sectionTitle}>Suas últimas viagens</Text>{history.map(ride=><View style={s.historyRow} key={ride.id}><View style={s.recentCopy}><Text numberOfLines={1} style={s.recentTitle}>{ride.destination.label.split(',')[0]}</Text><Text style={s.small}>{statuses[ride.status]}</Text></View><Text style={s.recentTitle}>{money(ride.fareCents)}</Text></View>)}</View>}
      <Text style={s.testNote}>{syncStatus==='live'?'Atualizações ao vivo':syncStatus==='reconnecting'?'Reconectando · atualização periódica ativa':'Conectando às atualizações'} · pagamentos simulados</Text>
    </ScrollView>
    <SafeAreaView edges={['bottom']} style={s.nav}><View style={s.navRow}>
      <Nav label="Início" symbol="⌂" selected onPress={()=>scroll.current?.scrollTo({y:0,animated:true})}/>
      <Nav label="Chamadas" symbol="⌖" onPress={()=>openMap()}/>
      <Nav label="Carteira" symbol="≡" onPress={()=>router.push('/wallet')}/>
      <Nav label="Conta" symbol="○" onPress={()=>router.push('/profile')}/>
    </View></SafeAreaView>
    {map.open&&<DriverMap {...props} selectedId={map.selectedId} close={()=>setMap({open:false,selectedId:null})}/>}
  </SafeAreaView>;
}

function Nav({label,symbol,selected,onPress}:{label:string;symbol:string;selected?:boolean;onPress:()=>void}) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={s.navItem}><Text style={s.navSymbol}>{symbol}</Text><Text style={selected?s.navSelected:s.navLabel}>{label}</Text></Pressable>;
}
function Shortcut({symbol,title,subtitle,onPress}:{symbol:string;title:string;subtitle:string;onPress:()=>void}) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={s.recentRow}><View style={s.placeIcon}><Text style={s.placeGlyph}>{symbol}</Text></View><View style={s.recentCopy}><Text style={s.recentTitle}>{title}</Text><Text style={s.small}>{subtitle}</Text></View><Text style={s.chevron}>›</Text></Pressable>;
}

function DriverMap(props:Props&{selectedId:string|null;close:()=>void}) {
  const {state,busy,error,mutate}=useSession();
  const user=state!.user;
  const calls=state!.rides.filter(ride=>ride.status==='SEARCHING');
  const [selected,setSelected]=useState(props.selectedId);
  const displayed=props.active||calls.find(ride=>ride.id===selected)||calls[0];
  const {insets,height,setHeight,stops,mode,sheetY,pan,snap}=useMapSheet(displayed?.id||null,!!displayed,'preview');
  const counterpart=props.active?state!.users.find(person=>person.id===props.active!.passengerId):null;
  const action=props.active?driverNextAction(props.active.status):null;
  return <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={props.close}>
    <View style={s.planner} onLayout={event=>setHeight(event.nativeEvent.layout.height)}>
      <Animated.View style={{position:'absolute',top:0,left:0,right:0,height:sheetY}}><TripMap fullScreen bottomInset={1} origin={displayed?.origin} destination={displayed?.destination} drivers={state!.users.filter(person=>person.id===user.id)} encodedPolyline={props.active?props.encodedPolyline:undefined}/></Animated.View>
      <View style={[s.mapHeader,{top:insets.top+12}]}><Pressable accessibilityRole="button" accessibilityLabel="Voltar ao início" style={s.backButton} onPress={props.close}><Text style={s.backArrow}>←</Text></Pressable><View style={s.mapPill}><View style={s.liveDot}/><Text style={s.mapPillText}>{props.active?statuses[props.active.status]:'Sua área de operação'}</Text></View></View>
      <Animated.View style={[s.sheet,{top:0,height:Math.max(220,height-stops.expanded),transform:[{translateY:sheetY}]}]}>
        <Pressable {...pan.panHandlers} accessibilityRole="adjustable" accessibilityLabel="Painel de corridas. Arraste para cima ou para baixo" accessibilityActions={[{name:'increment',label:'Expandir corridas'},{name:'decrement',label:'Revelar mapa'}]} onAccessibilityAction={event=>snap(event.nativeEvent.actionName==='increment'?'expanded':'peek')} onPress={()=>snap(mode==='expanded'?'preview':'expanded')} style={s.sheetHandle}><View style={s.grabber}/><View style={s.sheetHeading}><Text style={s.sheetTitle}>{props.active?'Sua viagem, em movimento':'Chamadas próximas'}</Text><Text style={s.chevron}>{mode==='expanded'?'⌄':'⌃'}</Text></View></Pressable>
        <ScrollView style={{height:Math.max(0,height-stops[mode]-86),flexGrow:0,flexShrink:0}} contentContainerStyle={{paddingHorizontal:24,paddingBottom:insets.bottom+24}} showsVerticalScrollIndicator={false}>
          {mode==='peek'?<Text numberOfLines={1} style={s.small}>{displayed?displayed.destination.label:user.online?'Aguardando novas chamadas':'Você está offline'}</Text>:<>
            {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
            {!!props.routeError&&props.active&&<Text accessibilityRole="alert" style={s.error}>{props.routeError}</Text>}
            {props.active?<>
              <Text style={d.ridePhase}>{statuses[props.active.status]}</Text>
              <RouteDetails ride={props.active}/>
              {counterpart&&<View style={d.contact}><View style={s.avatar}><Text style={s.avatarText}>{counterpart.name.slice(0,1).toUpperCase()}</Text></View><View style={s.recentCopy}><Text style={s.recentTitle}>{counterpart.name}</Text><Text style={s.small}>Passageiro</Text></View>{counterpart.phone&&<Pressable accessibilityRole="button" accessibilityLabel="Conversar com passageiro pelo WhatsApp" style={d.contactButton} onPress={()=>void Linking.openURL(`https://wa.me/${counterpart.phone}`).catch(()=>Alert.alert('WhatsApp','Não foi possível abrir o contato.'))}><Text style={s.retryText}>Conversar ↗</Text></Pressable>}</View>}
              {action&&<Pressable accessibilityRole="button" disabled={busy} onPress={()=>void mutate(`/rides/${props.active!.id}/status`,'POST',{status:action.status}).then(success=>{if(success&&action.status==='COMPLETED')props.close();})} style={[s.confirm,busy&&s.disabled]}><Text style={s.confirmText}>{busy?'Atualizando…':action.label}</Text><Text style={s.confirmArrow}>→</Text></Pressable>}
              {['ACCEPTED','ARRIVED'].includes(props.active.status)&&<Pressable accessibilityRole="button" disabled={busy} onPress={()=>Alert.alert('Cancelar corrida?','O passageiro será informado do cancelamento.',[{text:'Manter corrida',style:'cancel'},{text:'Cancelar corrida',style:'destructive',onPress:()=>void mutate(`/rides/${props.active!.id}/status`,'POST',{status:'CANCELLED'}).then(success=>{if(success)props.close();})}])} style={s.retryButton}><Text style={d.cancelText}>Cancelar corrida</Text></Pressable>}
            </>:<>
              {!user.approved?<Text style={s.small}>Seu cadastro está em análise. Envie os documentos pelo perfil e aguarde a aprovação.</Text>:!user.online?<Text style={s.small}>Fique disponível na tela inicial para receber chamadas próximas.</Text>:!calls.length?<View style={s.emptyRecent}><Text style={s.emptyTitle}>Pronto para o próximo caminho.</Text><Text style={s.small}>As chamadas próximas aparecerão aqui. Você pode explorar o mapa enquanto aguarda.</Text></View>:calls.map(ride=><View key={ride.id} style={[d.offer,displayed?.id===ride.id&&d.selectedOffer]}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Ver trajeto para ${ride.destination.label}`} onPress={()=>setSelected(ride.id)}><RouteDetails ride={ride}/></Pressable>
                <Pressable accessibilityRole="button" disabled={busy||!canAcceptOffer(user,ride,props.active)} onPress={()=>void mutate(`/rides/${ride.id}/accept`,'POST',{})} style={[s.confirm,(busy||!canAcceptOffer(user,ride,props.active))&&s.disabled]}><Text style={s.confirmText}>{busy?'Aguarde…':'Aceitar corrida'}</Text><Text style={s.confirmArrow}>→</Text></Pressable>
              </View>)}
            </>}
          </>}
        </ScrollView>
      </Animated.View>
    </View>
  </Modal>;
}
function RouteDetails({ride}:{ride:Ride}) {
  return <View><View style={s.routeSummary}><Text style={s.fieldLabel}>PARTIDA</Text><Text style={s.routeText}><Text style={s.originDot}>● </Text>{ride.origin.label}</Text><Text style={s.fieldLabel}>DESTINO</Text><Text style={s.routeText}>▪ {ride.destination.label}</Text></View><View style={s.quoteCard}><View style={s.quoteTop}><View style={s.recentCopy}><Text style={s.categoryName}>Mobilidade</Text><Text style={s.small}>{ride.distanceKm} km · {ride.durationMin} min</Text></View><Text style={s.price}>{money(ride.fareCents)}</Text></View><Text style={s.quoteNote}>Valor bruto da corrida · pagamento simulado</Text></View></View>;
}

const d=StyleSheet.create({
  intro:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:12,marginBottom:8},status:{flexDirection:'row',alignItems:'center',gap:6,backgroundColor:'#f1f3ef',paddingHorizontal:9,paddingVertical:7,borderRadius:16},statusOnline:{backgroundColor:'#e3efdc'},dot:{width:6,height:6,borderRadius:3,backgroundColor:'#939a90'},dotOnline:{backgroundColor:'#28754f'},statusText:{fontSize:9,fontWeight:'600',color:'#52634e'},availability:{alignSelf:'flex-start',maxWidth:'100%',backgroundColor:'#17231e',borderRadius:17,flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:14,paddingVertical:12,marginTop:18},help:{fontSize:12,lineHeight:19,color:'#7c847e',marginTop:14},callsEntry:{marginTop:24},callsTitle:{fontSize:17,fontWeight:'600',letterSpacing:-0.5,color:'#17231e'},metrics:{flexDirection:'row',gap:12,marginTop:20},metric:{flex:1,borderWidth:1,borderColor:'#e6ebe2',borderRadius:19,padding:15,gap:8},metricValue:{fontSize:23,fontWeight:'700',letterSpacing:-0.7,color:'#17231e'},activeCard:{marginTop:22,padding:22,backgroundColor:'#183727',borderRadius:25},activeTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},activeLabel:{fontSize:9,letterSpacing:1.7,fontWeight:'700',color:'#b8d4a7'},activeState:{fontSize:10,color:'#dce9d2'},activeTitle:{fontSize:23,lineHeight:29,fontWeight:'700',letterSpacing:-0.6,color:'#fff',marginTop:18},activeBottom:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:19,gap:12},activeFare:{color:'#fff',fontSize:21,fontWeight:'700'},activeLink:{fontSize:10,color:'#d2e3c4',flexShrink:1},preferences:{marginTop:20,padding:17,borderRadius:20,backgroundColor:'#f8faf5'},secondary:{padding:14,borderRadius:14,backgroundColor:'#eaf0e4',marginTop:16},offer:{padding:15,borderWidth:1,borderColor:'#e3e8de',borderRadius:20,marginBottom:16},selectedOffer:{borderColor:'#91ad83'},ridePhase:{alignSelf:'flex-start',backgroundColor:'#e9f0e3',borderRadius:12,paddingHorizontal:12,paddingVertical:7,fontSize:11,fontWeight:'600',color:'#28583e',marginBottom:13},contact:{flexDirection:'row',alignItems:'center',gap:10,marginTop:18},contactButton:{padding:10},cancelText:{color:'#a74430',fontSize:12,textAlign:'center'},
});
