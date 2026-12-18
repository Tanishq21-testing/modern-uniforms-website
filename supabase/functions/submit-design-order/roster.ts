// Single-line CSV records match the existing production sheet validator.
export function roster(text: string, quantity: number) {
  const rows = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/).filter(s => s.trim()).map((s,i) => {
    const cells: string[] = [];
    const field = /(?:"((?:[^"]|"")*)"|([^",]*))(,|$)/y;
    for (;;) {
      const m = field.exec(s);
      if (!m) throw Error('Check CSV quoting on row ' + (i+1));
      cells.push((m[1] ?? m[2]).replaceAll('""','"').trim());
      if (!m[3]) break;
    }
    return cells;
  });
  const header = rows.shift()?.map(s=>s.toLowerCase()) ?? [];
  const e = header.indexOf('email'), z = header.indexOf('size');
  if (e<0 || z<0 || new Set(header).size!==header.length) throw Error('Use unique column headings including Email and Size.');
  if (rows.length!==quantity) throw Error('Include exactly one row per garment.');
  const seen = new Set<string>();
  return rows.map((r,i)=>{
    const email = r[e]?.toLowerCase(), size = r[z];
    if (r.length!==header.length || !size || size.length>32 || !email || email.length>254 ||
        !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email) || seen.has(email))
      throw Error('Check row '+(i+2)+'. Each student needs a unique email and a size.');
    seen.add(email);
    return {email,size};
  });
}
