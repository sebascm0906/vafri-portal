'use client';
import {useSyncExternalStore} from 'react';
import {ApplicationReview} from './ApplicationReview';
import {CustomerWorkspace} from './CustomerWorkspace';

const subscribe=(cb:()=>void)=>{window.addEventListener('hashchange',cb);return()=>window.removeEventListener('hashchange',cb);};
const readView=()=>window.location.hash==='#altas'?'applications':'customers';

/** Management/Submanagement: authorized customers, or the sellers' applications (#altas, chosen from the side menu). */
export function ExecutiveCustomers(){
 const view=useSyncExternalStore(subscribe,readView,()=>'customers');
 return view==='applications'?<ApplicationReview/>:<CustomerWorkspace/>;
}
