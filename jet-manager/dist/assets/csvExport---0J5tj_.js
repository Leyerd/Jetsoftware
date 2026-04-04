const l=(o,s,n=";")=>{const c=e=>{const t=String(e??"");return t.includes(n)||t.includes('"')||t.includes(`
`)?'"'+t.replace(/"/g,'""')+'"':t};return[o.map(c).join(n),...s.map(e=>e.map(c).join(n))].join(`\r
`)},a=(o,s)=>{const n="\uFEFF",c=new Blob([n+o],{type:"text/csv;charset=utf-8"}),r=URL.createObjectURL(c),e=document.createElement("a");e.href=r,e.download=s,e.click(),URL.revokeObjectURL(r)};export{a as d,l as g};
