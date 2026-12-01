import {useCallback,useEffect,useMemo,useState} from 'react';
import {Animated,Keyboard,PanResponder,useAnimatedValue,useWindowDimensions} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {releaseSheet,sheetStops} from '../../../../packages/client/booking-sheet.mjs';

export type SheetMode='expanded'|'preview'|'peek';
export function useMapSheet(viewKey:string|null,ready:boolean,initialMode:SheetMode='expanded') {
  const insets=useSafeAreaInsets(),window=useWindowDimensions();
  const [height,setHeight]=useState(window.height);
  const stops=useMemo(()=>sheetStops(height,insets.top,insets.bottom),[height,insets.top,insets.bottom]);
  const [panel,setPanel]=useState<{key:string|null;mode:SheetMode;revision:number}>({key:viewKey,mode:initialMode,revision:0});
  const mode=panel.key===viewKey?panel.mode:ready?'preview':'expanded';
  const position=useAnimatedValue(stops[initialMode]);
  const sheetY=position.interpolate({inputRange:[stops.expanded,Math.max(stops.expanded+1,stops.peek)],outputRange:[stops.expanded,Math.max(stops.expanded+1,stops.peek)],extrapolate:'clamp'});
  const snap=useCallback((target:SheetMode)=>setPanel(previous=>({key:viewKey,mode:target,revision:previous.revision+1})),[viewKey]);
  useEffect(()=>{
    if(mode!=='expanded')Keyboard.dismiss();
    position.flattenOffset();
    Animated.spring(position,{toValue:stops[mode],useNativeDriver:false,damping:28,stiffness:270,mass:0.9}).start();
    return ()=>position.stopAnimation();
  },[mode,stops,position,panel.revision]);
  const pan=useMemo(()=>PanResponder.create({
    onMoveShouldSetPanResponder:(_,gesture)=>Math.abs(gesture.dy)>6&&Math.abs(gesture.dy)>Math.abs(gesture.dx),
    onPanResponderGrant:()=>{Keyboard.dismiss();position.stopAnimation(()=>position.extractOffset());},
    onPanResponderMove:(_,gesture)=>position.setValue(gesture.dy),
    onPanResponderRelease:(_,gesture)=>{
      position.flattenOffset();
      position.stopAnimation(value=>{const y=releaseSheet(value,gesture.vy,stops);snap(y===stops.expanded?'expanded':y===stops.peek?'peek':'preview');});
    },
    onPanResponderTerminate:()=>{position.flattenOffset();snap(mode);},
  }),[position,stops,snap,mode]);
  return {insets,height,setHeight,stops,mode,sheetY,pan,snap};
}
