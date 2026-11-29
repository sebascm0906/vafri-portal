import type {ReactNode} from 'react';
import {PortalGuard} from '@/auth/PortalGuard';

export default function Layout({children}:{children:ReactNode}){
 return <PortalGuard role="warehouse_view">{children}</PortalGuard>;
}
