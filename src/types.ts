export type Cell = { address:string; value:number|string|boolean|null; formula?:string; format?:string; error?:string }
export type Sheet = { name:string; cells:Record<string,Cell>; hidden?:boolean }
export type Workbook = { name:string; sheets:Sheet[]; warnings:string[] }
