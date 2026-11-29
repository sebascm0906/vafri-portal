"use client";
import {useState} from 'react';
import {usePortalSession,announceAccessChange} from '@/auth/use-portal-session';
import {isCombinedSeller,useSellerSwitch} from '@/auth/seller-access';
import {AppShell} from '@/ui/AppShell';
import {portalNavigation} from '@/ui/navigation';
import {SellerMini} from './SellerMini';

/** Uses only the seller's existing route access; inventory keeps its own scope checks. */
export function SellerMiniPage(){
 const state=usePortalSession();
 const {api,session,setSession,loading,error,busyRef}=state;
 const [working,setWorking]=useState(false);
 const [logoutError,setLogoutError]=useState('');
 const switching=useSellerSwitch('supply',state);
 if(loading||switching)return <main><p role="status">Verificando acceso…</p></main>;
 const screen=<SellerMini/>;
 if(!session||session.activeAccess?.role!=='supply'||!isCombinedSeller(session))return screen;
 async function logout(){
  if(busyRef.current)return;
  busyRef.current=true;setWorking(true);setLogoutError('');
  try{await api.logout();setSession(null);announceAccessChange();window.location.assign('/');}
  catch{setLogoutError('No se pudo confirmar el cierre de sesión. Revisa tu conexión.');}
  finally{busyRef.current=false;setWorking(false);}
 }
 return <AppShell portalLabel="Vendedor" companyName="" userName={session.name}
  navigation={portalNavigation('seller',{catalog:false,supply:true})} working={working}
  error={logoutError||error} onLogout={()=>void logout()}>{screen}</AppShell>;
}
