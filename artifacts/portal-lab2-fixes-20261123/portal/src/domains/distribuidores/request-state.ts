import type {DistributorRequest} from './real-api';
export function cutoffClosed(row:DistributorRequest,serverNow:string,elapsed=0){
 return !row.cutoff || row.cutoffReached || Date.parse(row.cutoff)<=Date.parse(serverNow)+elapsed;
}
export function requestState(row:DistributorRequest,serverNow:string,elapsed=0){
 return row.confirmation?'confirmed':cutoffClosed(row,serverNow,elapsed)?'attention':'pending';
}
