// Read the encoded dimensions before handing the image to the browser decoder.
export function imageSize(bytes) {
  const view=new DataView(bytes);
  const ascii=(offset,length)=>String.fromCharCode(...new Uint8Array(bytes,offset,length));
  if (view.byteLength>=24 && view.getUint32(0)===0x89504e47 && ascii(12,4)==='IHDR')
    return [view.getUint32(16),view.getUint32(20)];
  if (view.byteLength>=26 && ascii(0,2)==='BM')
    return [Math.abs(view.getInt32(18,true)),Math.abs(view.getInt32(22,true))];
  if (view.byteLength>=10 && /^GIF8[79]a$/.test(ascii(0,6)))
    return [view.getUint16(6,true),view.getUint16(8,true)];
  if (view.byteLength>=30 && ascii(0,4)==='RIFF' && ascii(8,4)==='WEBP') {
    if (ascii(12,4)==='VP8X') {
      const read24=offset=>view.getUint16(offset,true)+(view.getUint8(offset+2)<<16)+1;
      return [read24(24),read24(27)];
    }
    if (ascii(12,4)==='VP8L' && view.getUint8(20)===0x2f) {
      const dimensions=view.getUint32(21,true);
      return [(dimensions&0x3fff)+1,((dimensions>>>14)&0x3fff)+1];
    }
    if (ascii(12,4)==='VP8 ' && ascii(23,3)==='\x9d\x01\x2a')
      return [view.getUint16(26,true)&0x3fff,view.getUint16(28,true)&0x3fff];
  }
  if (view.byteLength>=4 && view.getUint16(0)===0xffd8) {
    let offset=2;
    while (offset+4<=view.byteLength && view.getUint8(offset++)===0xff) {
      const marker=view.getUint8(offset++);
      if (marker===0xff) { offset--; continue; }
      if (marker===0xda || marker===0xd9) break;
      const length=view.getUint16(offset);
      if (length<2 || offset+length>view.byteLength) break;
      if (marker>=0xc0 && marker<=0xcf && ![0xc4,0xc8,0xcc].includes(marker) && length>=7)
        return [view.getUint16(offset+5),view.getUint16(offset+3)];
      offset+=length;
    }
  }
  throw new Error('Immagine non leggibile. Usa PNG, JPEG, BMP, GIF o WebP.');
}
