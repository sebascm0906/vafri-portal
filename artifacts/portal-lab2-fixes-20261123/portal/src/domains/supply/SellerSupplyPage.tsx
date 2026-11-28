'use client';
import {useState} from 'react';
import {usePortalSession,announceAccessChange} from '@/auth/use-portal-session';
import {isCombinedSeller,useSellerSwitch} from '@/auth/seller-access';
import {AppShell} from '@/ui/AppShell';
import {portalNavigation} from '@/ui/navigation';
import {Supply} from './Supply';
import {SupplyAvailability} from './Availability';
import styles from './Supply.module.css';

/** «Solicitar mercancía» inside the single «Vendedor» access (owner 2026-11-28). Arriving from
 * «Vender» selects the seller's own supply access; the screen itself is unchanged. */
export function SellerSupplyPage(){
 // Requests switched off: the informative page needs no session.
 if(process.env.NEXT_PUBLIC_ROUTE_SUPPLY!=='1')return <SupplyAvailability/>;
 return <CombinedSupply/>;
}
function CombinedSupply(){
 const state=usePortalSession();const {api,session,setSession,loading,error,busyRef}=state;
 const [working,setWorking]=useState(false);
 const switching=useSellerSwitch('supply',state);
 if(loading||switching)return <main className={styles.page}><p role="status">Verificando acceso…</p></main>;
 const screen=<Supply/>;
 if(!session||session.activeAccess?.role!=='supply'||!isCombinedSeller(session))return screen;
 async function logout(){if(busyRef.current)return;busyRef.current=true;setWorking(true);try{await api.logout();setSession(null);announceAccessChange();window.location.assign('/');}finally{busyRef.current=false;setWorking(false);}}
 return <AppShell portalLabel="Vendedor" companyName={session.activeAccess.companyName} userName={session.name}
  navigation={portalNavigation('seller',{catalog:false,supply:true})} working={working} error={error} onLogout={()=>void logout()}>{screen}</AppShell>;
}
