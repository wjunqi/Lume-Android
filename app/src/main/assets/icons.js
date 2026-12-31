const icons={
logo:'<g fill="currentColor" stroke="none" transform="translate(2.5,0) skewX(-11)"><rect x="0" y="9.5" width="3.8" height="9.4" rx="1.9"/><rect x="5.15" y="4.5" width="3.8" height="17.2" rx="1.9"/><rect x="10.3" y="1.7" width="3.8" height="20.6" rx="1.9"/><rect x="15.45" y="5.8" width="3.8" height="13.6" rx="1.9"/><rect x="20.6" y="8.3" width="3.8" height="7" rx="1.9"/></g>',
status:'<g fill="currentColor" stroke="none"><path d="M1 4.7a13 13 0 0 1 16 0L9 15zM20 14.5h13V1.6z"/><rect x="39" y="3.2" width="21" height="10.8" rx="3" fill="none" stroke="currentColor" stroke-width="1.25"/><rect x="40.6" y="4.8" width="15.7" height="7.6" rx="1.4"/><path d="M61.5 6.3q2.6 2.5 0 4.8z"/></g>',
home:'<path d="m3 10.3 7.1-6.2q1.9-1.75 3.8 0l7.1 6.2v8a2.7 2.7 0 0 1-2.7 2.7H5.7A2.7 2.7 0 0 1 3 18.3z"/><path d="M9.5 16.6h5" class="inverse"/>',
search:'<circle cx="10.7" cy="10.7" r="7.45"/><path d="m16.4 16.4 4.6 4.7"/>',
library:'<path d="M3.8 4v16M9 4v16"/><rect x="14.25" y="3.3" width="5.3" height="17" rx="1.5" transform="rotate(-14 16.9 12)"/>',
list:'<path d="M8 5.7h13M8 12h13M8 18.3h13M3 5.7h.35M3 12h.35M3 18.3h.35" stroke-width="2.15"/>',
grid:'<rect x="3.3" y="3.3" width="6.6" height="6.6" rx="1.6"/><rect x="14.1" y="3.3" width="6.6" height="6.6" rx="1.6"/><rect x="3.3" y="14.1" width="6.6" height="6.6" rx="1.6"/><rect x="14.1" y="14.1" width="6.6" height="6.6" rx="1.6"/>',
queue:'<path d="M3 5h18M3 11.8h9M3 18.6h9"/><path fill="currentColor" stroke="none" d="M16 11.2Q16 10 17.1 10.6L22.5 14.2Q23.6 15 22.5 15.8L17.1 19.5Q16 20.2 16 18.85Z"/>',
play:'<path stroke="none" fill="currentColor" d="M5.1 3.7C5.1 1.57 6.6.95 8.32 1.96L21.4 10.2Q23.88 12 21.4 13.8L8.32 22.04C6.6 23.05 5.1 22.43 5.1 20.3Z"/>',
pause:'<g fill="currentColor" stroke="none"><rect x="4.8" y="2.4" width="5.4" height="19.2" rx="1.45"/><rect x="13.8" y="2.4" width="5.4" height="19.2" rx="1.45"/></g>',
next:'<g fill="currentColor" stroke="none"><path d="M1.8 5.7Q1.8 3 4.1 4.4L13.8 10.9Q15.2 12 13.8 13.1L4.1 19.6Q1.8 21 1.8 18.3Z"/><rect x="16.25" y="4.2" width="3.8" height="15.6" rx="1.25"/></g>',
shuffle:'<path d="M3 6.3h1.2c5.7 0 8.2 11.4 13.3 11.4H21m-3.2-3.2 3.2 3.2-3.2 3.2M3 17.7h1.2c1.75 0 3.5-1.45 5.05-3.45m4.1-5.1C14.75 7.45 16 6.3 17.5 6.3H21m-3.2-3.2L21 6.3l-3.2 3.2" stroke-width="1.95"/>',
repeat:'<path d="m15.8 2.6 3.1 3.1-3.1 3.1m3.1-3.1H7.2a4 4 0 0 0-4 4V13m5 8.4-3.1-3.1 3.1-3.1m-3.1 3.1h11.7a4 4 0 0 0 4-4V11" stroke-width="1.95"/>',
heart:'<path d="M12 20.45 3.8 12.5C-1.1 7.4 5.6-.2 11 5.1L12 6.2l1-1.1c5.4-5.3 12.1 2.3 7.2 7.4Z"/>',
dots:'<g stroke="none" fill="currentColor"><circle cx="4.7" cy="12" r="1.75"/><circle cx="12" cy="12" r="1.75"/><circle cx="19.3" cy="12" r="1.75"/></g>',
down:'<path d="m4.8 8.5 7.2 7.1 7.2-7.1" stroke-width="2.45"/>',
right:'<path d="m9 5 7 7-7 7"/>',
close:'<path d="m6 6 12 12m0-12L6 18"/>',
lyrics:'<path d="M4 17.2a3 3 0 0 1-1.7-2.8V6.7a3.5 3.5 0 0 1 3.5-3.5h12.4a3.5 3.5 0 0 1 3.5 3.5v7.7a3.5 3.5 0 0 1-3.5 3.5H12l-5.05 3.35a.6.6 0 0 1-.95-.5V18"/><path d="M7.1 9.7Q7.1 7.9 9 7.9h1.3v2.6q0 2.9-2.45 3.8l-.6-1.35q1.4-.65 1.4-1.95h-.55q-1 0-1-1.3Zm6.1 0Q13.2 7.9 15.1 7.9h1.3v2.6q0 2.9-2.45 3.8l-.6-1.35q1.4-.65 1.4-1.95h-.55q-1 0-1-1.3Z" fill="currentColor" stroke="none"/>',
expand:'<path d="M3.7 9.4V5.6q0-1.9 1.9-1.9h3.8m5.2 0h3.8q1.9 0 1.9 1.9v3.8m0 5.2v3.8q0 1.9-1.9 1.9h-3.8m-5.2 0H5.6q-1.9 0-1.9-1.9v-3.8"/>',
contract:'<path d="M9.4 3v4.5q0 1.9-1.9 1.9H3m18 0h-4.5q-1.9 0-1.9-1.9V3m0 18v-4.5q0-1.9 1.9-1.9H21m-18 0h4.5q1.9 0 1.9 1.9V21"/>',
cloud:'<path d="M7.5 18.5h10.1a4.7 4.7 0 1 0 0-9.4 6.25 6.25 0 0 0-12.14.3 4.65 4.65 0 0 0 2.04 9.1Z"/><path d="m9.6 13.3 2.4-2.4 2.4 2.4M12 11v5"/>',
cal:'<rect x="3" y="5" width="18" height="16" rx="4"/><path d="M7.75 3v4m8.5-4v4M3 10h18"/>',
plus:'<path d="M12 4v16M4 12h16"/>',
check:'<path d="m4 12.3 5 5 11-11"/>',
back:'<path d="m14.5 5-7 7 7 7"/>',
album:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.7"/>',
wave:'<path d="M3 10v4m4.5-8v12M12 3v18m4.5-13v8m4.5-6v4" stroke-width="2.3"/>'
}
icons.prev='<g transform="translate(24 0) scale(-1 1)">'+icons.next+'</g>'
icons.one=icons.repeat+'<path d="m10.7 11 1.6-1.3v4.85"/>'
function icon(name){
 return '<svg viewBox="'+(name==='status'?'0 0 64 17':name==='logo'?'-1 0 28 24':'0 0 24 24')+'" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+icons[name]+'</svg>'
}
const wave='<i class="eq"><i></i><i></i><i></i><i></i></i>'
