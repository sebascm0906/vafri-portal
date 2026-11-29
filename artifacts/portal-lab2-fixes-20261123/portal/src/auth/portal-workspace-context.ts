'use client';
import {createContext} from 'react';
import type {PortalSession} from './portal-api';
/** A workspace may hold navigation while a server mutation has an uncertain outcome. */
export const PortalWorkspaceContext=createContext<{session:PortalSession;setPending:(pending:boolean)=>void}|null>(null);
