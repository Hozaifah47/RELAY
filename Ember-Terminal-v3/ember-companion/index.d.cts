import type { BrowserWindow } from 'electron'
export type PhoenixStatus='idle'|'working'|'testing'|'passed'|'review'|'done'|'paused'|'failed'|'blocked'|'offline'
export type PhoenixSettings={mode?:'off'|'perch'|'roam',corner?:'left'|'right',trail?:boolean,reduced?:boolean,updates?:boolean}
export declare function attachPhoenix(main: BrowserWindow,options?: PhoenixSettings & {available?:boolean,onFallback?:(text:string)=>void,onError?:(error:Error)=>void}):{configure:(patch:PhoenixSettings)=>void,update:(kind:PhoenixStatus)=>boolean,dispose:()=>void,available:boolean}
