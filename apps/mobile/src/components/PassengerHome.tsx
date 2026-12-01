import {useEffect,useRef,useState} from 'react';
import type {ComponentRef} from 'react';
import {ActivityIndicator,Animated,Keyboard,KeyboardAvoidingView,Modal,Platform,Pressable,ScrollView,Text,TextInput,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {router} from 'expo-router';
import type {Place,Ride} from '../lib/session';
import {money,statuses} from '../lib/session';
import {mapsEnabled,searchPlaces} from '../lib/maps';
import {journeyKey,nearbyPoints} from '../../../../packages/client/geo.mjs';
import {recentRideDestinations} from '../../../../packages/client/booking-sheet.mjs';
import {TripMap} from './TripMap';
import {mobilityStyles as s} from './mobility-styles';
import {useMapSheet} from '../lib/useMapSheet';

type Quote={fareCents:number;distanceKm:number;durationMin:number;encodedPolyline?:string;routeProvider?:string};
type Props={name:string;userId:string;rides:Ride[];origin:Place|null;destination:Place|null;quote:Quote|null;error:string;quoteError:string;locationMessage:string;busy:boolean;locating:boolean;
  setOrigin:(place:Place|null)=>void;setDestination:(place:Place|null)=>void;locateOrigin:()=>Promise<void>;recalculate:()=>void;requestRide:()=>Promise<boolean>};

export function PassengerHome(props:Props) {
  const [open,setOpen]=useState(false);
  const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
  const recent=recentRideDestinations(props.rides,props.userId);
  const history=props.rides.filter(ride=>ride.passengerId===props.userId).slice(0,5);
  return <SafeAreaView style={s.home} edges={['top','left','right']}>
    <ScrollView ref={scroll} contentContainerStyle={s.homeContent} showsVerticalScrollIndicator={false}>
      <View style={s.header}><Text style={s.wordmark}>mobilidade<Text style={s.brandDot}>.</Text></Text><Pressable accessibilityRole="button" accessibilityLabel="Abrir minha conta" onPress={()=>router.push('/profile')} style={s.avatar}><Text style={s.avatarText}>{props.name.trim().slice(0,1).toUpperCase()}</Text></Pressable></View>
      <Text style={s.greeting}>Olá, {props.name.split(' ')[0]}.</Text>
      <Text style={s.headline}>Seu dia tem{`\n`}muitos caminhos.</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Para onde vamos? Escolher partida e destino" onPress={()=>setOpen(true)} style={({pressed})=>[s.searchBar,pressed&&s.pressed]}><Text style={s.searchIcon}>⌕</Text><Text style={s.searchTitle}>Para onde vamos?</Text><View style={s.searchArrow}><Text style={s.arrow}>↗</Text></View></Pressable>
      <View style={s.sectionHeader}><Text style={s.sectionTitle}>Vamos de carro</Text><Text style={s.caption}>DO SEU JEITO</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Pedir uma corrida Mobilidade" onPress={()=>setOpen(true)} style={s.hero}>
        <View style={s.heroCopy}><Text style={s.heroTag}>MOBILIDADE</Text><Text style={s.heroTitle}>Você escolhe.{`\n`}A gente conecta.</Text><View style={s.heroCta}><Text style={s.heroCtaText}>Pedir uma corrida</Text><Text style={s.heroCtaText}>↗</Text></View></View>
        <View style={s.carScene} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><View style={s.sceneCircle}/><View style={s.carRoof}/><View style={s.carWindow}/><View style={s.carBody}/><View style={s.carLight}/><View style={[s.wheel,{left:8}]}/><View style={[s.wheel,{right:8}]}/><View style={s.road}/></View>
      </Pressable>
      <View style={s.sectionHeader}><Text style={s.sectionTitle}>Seus últimos destinos</Text><Text style={s.caption}>RECENTES</Text></View>
      {recent.length?recent.map((place)=><Pressable key={`${place.lat}-${place.lng}`} accessibilityRole="button" onPress={()=>{props.setDestination(place);setOpen(true);}} style={s.recentRow}><View style={s.placeIcon}><Text style={s.placeGlyph}>↗</Text></View><View style={s.recentCopy}><Text numberOfLines={1} style={s.recentTitle}>{place.label.split(',')[0]}</Text><Text numberOfLines={1} style={s.small}>{place.label}</Text></View><Text style={s.chevron}>›</Text></Pressable>):<View style={s.emptyRecent}><Text style={s.emptyTitle}>Seu próximo destino está por vir.</Text><Text style={s.small}>Escolha um endereço e comece uma nova viagem.</Text></View>}
      {!!props.error&&<Text accessibilityRole="alert" style={s.error}>{props.error}</Text>}
      {!!history.length&&<View style={s.history}><Text style={s.sectionTitle}>Suas viagens</Text>{history.map(ride=><View key={ride.id} style={s.historyRow}><View style={s.recentCopy}><Text numberOfLines={1} style={s.recentTitle}>{ride.destination.label.split(',')[0]}</Text><Text style={s.small}>{statuses[ride.status]}</Text></View><Text style={s.recentTitle}>{money(ride.fareCents)}</Text></View>)}</View>}
      <Text style={s.testNote}>Versão de teste · pagamentos simulados</Text>
    </ScrollView>
    <SafeAreaView edges={['bottom']} style={s.nav}><View style={s.navRow}><Pressable style={s.navItem} accessibilityRole="button" onPress={()=>scroll.current?.scrollTo({y:0,animated:true})}><Text style={s.navSymbol}>⌂</Text><Text style={s.navSelected}>Início</Text></Pressable><Pressable style={s.navItem} accessibilityRole="button" onPress={()=>scroll.current?.scrollToEnd({animated:true})}><Text style={s.navSymbol}>≡</Text><Text style={s.navLabel}>Atividade</Text></Pressable><Pressable style={s.navItem} accessibilityRole="button" onPress={()=>router.push('/profile')}><Text style={s.navSymbol}>○</Text><Text style={s.navLabel}>Conta</Text></Pressable></View></SafeAreaView>
    {open&&<JourneyPlanner {...props} close={()=>{Keyboard.dismiss();setOpen(false);}}/>}
  </SafeAreaView>;
}

function JourneyPlanner(props:Props&{close:()=>void}) {
  const currentKey=journeyKey(props.origin,props.destination);
  const ready=!!currentKey&&!nearbyPoints(props.origin,props.destination);
  const {insets,height,setHeight,stops,mode,sheetY,pan,snap}=useMapSheet(currentKey,ready);
  const title=mode==='expanded'?'Seu próximo caminho':ready?'Seu trajeto está aqui':'Para onde vamos?';
  return <Modal visible animationType="slide" onRequestClose={props.close} presentationStyle="fullScreen">
    <KeyboardAvoidingView style={s.planner} behavior={Platform.OS==='ios'?'padding':undefined}>
      <View style={s.planner} onLayout={event=>setHeight(event.nativeEvent.layout.height)}>
        <Animated.View style={{position:'absolute',top:0,left:0,right:0,height:sheetY}}><TripMap fullScreen bottomInset={1} origin={props.origin} destination={props.destination} encodedPolyline={props.quote?.encodedPolyline} drivers={[]}/></Animated.View>
        <View style={[s.mapHeader,{top:insets.top+12}]}><Pressable accessibilityRole="button" accessibilityLabel="Voltar para o início" style={s.backButton} onPress={props.close}><Text style={s.backArrow}>←</Text></Pressable><View style={s.mapPill}><View style={s.liveDot}/><Text style={s.mapPillText}>{ready?'Seu trajeto':'Escolha seu caminho'}</Text></View></View>
        <Animated.View style={[s.sheet,{top:0,height:Math.max(220,height-stops.expanded),transform:[{translateY:sheetY}]}]}>
          <Pressable {...pan.panHandlers} accessibilityRole="adjustable" accessibilityLabel="Painel de endereços. Arraste para cima ou para baixo" accessibilityActions={[{name:'increment',label:'Expandir endereços'},{name:'decrement',label:'Revelar mapa'}]} onAccessibilityAction={event=>snap(event.nativeEvent.actionName==='increment'?'expanded':'peek')} onPress={()=>snap(mode==='expanded'?(ready?'preview':'peek'):'expanded')} style={s.sheetHandle}><View style={s.grabber}/><View style={s.sheetHeading}><Text style={s.sheetTitle}>{title}</Text><Text style={s.chevron}>{mode==='expanded'?'⌄':'⌃'}</Text></View></Pressable>
          <ScrollView style={{height:Math.max(0,height-stops[mode]-86),flexGrow:0,flexShrink:0}} contentContainerStyle={{paddingHorizontal:24,paddingBottom:insets.bottom+24}} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {mode==='expanded'?<JourneyFields origin={props.origin} destination={props.destination} setOrigin={props.setOrigin} setDestination={props.setDestination} disabled={props.busy||props.locating} locate={props.locateOrigin} locating={props.locating}/>:<Pressable accessibilityRole="button" accessibilityLabel="Alterar partida e destino" onPress={()=>snap('expanded')} style={s.routeSummary}><Text numberOfLines={1} style={s.routeText}><Text style={s.originDot}>● </Text>{props.origin?.label||'Escolha a partida'}</Text><Text numberOfLines={1} style={s.routeText}>▪ {props.destination?.label||'Escolha o destino'}</Text></Pressable>}
            {mode!=='peek'&&<>
              {!!props.locationMessage&&mode==='expanded'&&<Text style={s.small}>{props.locationMessage}</Text>}
              {nearbyPoints(props.origin,props.destination)&&<Text accessibilityRole="alert" style={s.error}>Escolha um destino a pelo menos 100 metros da origem.</Text>}
              {ready&&<View style={s.quoteCard}><View style={s.quoteTop}><View style={s.categoryIcon}><Text style={s.categoryGlyph}>↗</Text></View><View style={s.recentCopy}><Text style={s.categoryName}>Mobilidade</Text><Text style={s.small}>{props.quote?`${props.quote.durationMin} min · ${props.quote.distanceKm} km`:'Calculando seu trajeto…'}</Text></View>{props.quote?<Text style={s.price}>{money(props.quote.fareCents)}</Text>:!props.quoteError&&<ActivityIndicator color="#1e513d"/>}</View>{props.quote&&<Text style={s.quoteNote}>Estimativa do trajeto · pagamento simulado</Text>}</View>}
              {!!props.quoteError&&<Text accessibilityRole="alert" style={s.error}>{props.quoteError}</Text>}
              {!!props.error&&<Text accessibilityRole="alert" style={s.error}>{props.error}</Text>}
              {ready&&props.quoteError&&<Pressable accessibilityRole="button" onPress={props.recalculate} disabled={props.busy} style={s.retryButton}><Text style={s.retryText}>Recalcular trajeto</Text></Pressable>}
              {ready&&<Pressable accessibilityRole="button" disabled={props.busy||props.locating||!props.quote} onPress={()=>void props.requestRide()} style={[s.confirm,(!props.quote||props.busy||props.locating)&&s.disabled]}><Text style={s.confirmText}>{props.busy?'Solicitando…':'Confirmar corrida'}</Text><Text style={s.confirmArrow}>→</Text></Pressable>}
              {mode==='expanded'&&<Text style={s.searchHelp}>Escolha a partida e o destino nas sugestões. Arraste o painel para baixo para explorar o mapa.</Text>}
            </>}
          </ScrollView>
        </Animated.View>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

function JourneyFields({origin,destination,setOrigin,setDestination,disabled,locate,locating}:{origin:Place|null;destination:Place|null;setOrigin:Props['setOrigin'];setDestination:Props['setDestination'];disabled:boolean;locate:Props['locateOrigin'];locating:boolean}) {
  const [active,setActive]=useState<'origin'|'destination'|null>(null);
  const [draft,setDraft]=useState({origin:origin?.label||'',destination:destination?.label||''});
  const [search,setSearch]=useState<{key:string;results:Place[];loading:boolean;error:string;searched:boolean}>({key:'',results:[],loading:false,error:'',searched:false});
  const destinationInput=useRef<ComponentRef<typeof TextInput>>(null);
  const query=active?draft[active]:'';
  const selected=active==='origin'?origin:destination;
  const searchKey=`${active}:${query}`;
  const showResults=!!active&&query!==selected?.label&&query.trim().length>=3&&search.key===searchKey;
  const results=showResults?search.results:[],searching=showResults&&search.loading,error=showResults?search.error:'',searched=showResults&&search.searched;
  useEffect(()=>{
    if(!active||disabled||!mapsEnabled||query.trim().length<3||query===selected?.label) return;
    let alive=true;const controller=new AbortController();
    const timer=setTimeout(()=>{
      setSearch({key:searchKey,results:[],loading:true,error:'',searched:false});
      void searchPlaces(query,{signal:controller.signal}).then(found=>{if(alive)setSearch({key:searchKey,results:found,loading:false,error:'',searched:true});}).catch(error=>{if(alive&&!controller.signal.aborted)setSearch({key:searchKey,results:[],loading:false,error:error.message,searched:true});});
    },400);
    return ()=>{alive=false;clearTimeout(timer);controller.abort();};
  },[query,active,selected,disabled,searchKey]);
  function select(place:Place,field=active) {
    if(!field) return;
    if(field==='origin')setOrigin(place);else setDestination(place);
    setDraft(previous=>({...previous,[field]:place.label}));setActive(null);
    if(field==='origin'&&!destination)destinationInput.current?.focus();else Keyboard.dismiss();
  }
  return <>
    <View style={s.addressBox}>{(['origin','destination'] as const).map((field,index)=><View style={[s.addressRow,index===0&&s.addressDivider]} key={field}><View style={s.endpointMark}>{field==='origin'?<View style={s.circleMark}/>:<View style={s.squareMark}/>}</View><View style={s.recentCopy}><Text style={s.fieldLabel}>{field==='origin'?'PARTIDA':'DESTINO'}</Text><TextInput ref={field==='destination'?destinationInput:undefined} accessibilityLabel={field==='origin'?'Endereço de partida':'Endereço de destino'} style={s.addressInput} placeholder={field==='origin'?'De onde você sai?':'Para onde vamos?'} placeholderTextColor="#8a8e8a" value={active===field?draft[field]:(field==='origin'?origin?.label:destination?.label)||draft[field]} editable={!disabled} onFocus={()=>{setActive(field);setDraft(previous=>({...previous,[field]:(field==='origin'?origin?.label:destination?.label)||previous[field]}));}} onChangeText={text=>{setActive(field);setDraft(previous=>({...previous,[field]:text}));if(field==='origin')setOrigin(null);else setDestination(null);}} returnKeyType="search" autoCorrect={false} maxLength={160}/></View>{!!draft[field]&&<Pressable accessibilityRole="button" accessibilityLabel={field==='origin'?'Limpar partida':'Limpar destino'} disabled={disabled} onPress={()=>{setActive(field);setDraft(previous=>({...previous,[field]:''}));if(field==='origin')setOrigin(null);else setDestination(null);}} style={s.clearField}><Text style={s.clearGlyph}>×</Text></Pressable>}</View>)}</View>
    <Pressable accessibilityRole="button" disabled={disabled} onPress={()=>{setActive(null);Keyboard.dismiss();void locate();}} style={s.gpsButton}><Text style={s.gpsGlyph}>⌖</Text><Text style={s.gpsText}>{locating?'Localizando você…':'Usar minha localização como partida'}</Text></Pressable>
    {searching&&<View style={s.searchStatus}><ActivityIndicator color="#1e513d"/><Text style={s.small}>Buscando endereços…</Text></View>}
    {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    {searched&&!searching&&!results.length&&<Text style={s.small}>Nenhum resultado. Inclua a cidade na busca.</Text>}
    {results.map((place,index)=><Pressable key={`${place.lat}:${place.lng}:${index}`} accessibilityRole="button" disabled={disabled} onPress={()=>select(place)} style={s.suggestion}><View style={s.placeIcon}><Text style={s.placeGlyph}>↗</Text></View><View style={s.recentCopy}><Text style={s.recentTitle}>{place.label.split(',')[0]}</Text><Text style={s.small}>{place.label}</Text></View><Text style={s.chevron}>›</Text></Pressable>)}
    {!mapsEnabled&&<><Text style={s.small}>Selecione um dos locais de teste.</Text>{[{label:'Praça da Sé',lat:-23.5505,lng:-46.6333},{label:'Av. Paulista · MASP',lat:-23.5614,lng:-46.6559},{label:'Parque Ibirapuera',lat:-23.5874,lng:-46.6576}].map(place=><Pressable accessibilityRole="button" key={place.label} style={s.suggestion} onPress={()=>select(place,active||(!origin?'origin':'destination'))}><Text style={s.recentTitle}>{place.label}</Text></Pressable>)}</>}
    {(results.length>0||searched)&&<Text style={s.googleAttribution}>Google Maps</Text>}
  </>;
}
