
import { PDFDocument, rgb } from './vendor/pdf-lib.min.js';
import './vendor/fontkit.min.js';

const A4_PORTRAIT=[595,842];
const A4_LANDSCAPE=[842,595];
const INK=rgb(.08,.10,.13);
const LINE=rgb(.19,.21,.24);
const SECTION=rgb(.88,.89,.89);
const BLUE=rgb(.04,.36,.66);

function wrap(text,font,size,width) {
  const lines=[];
  for(const paragraph of String(text).split(/\r?\n/)){
    let line='';
    for(const word of paragraph.split(/\s+/)){
      if(!word)continue;
      const next=line?line+' '+word:word;
      if(font.widthOfTextAtSize(next,size)<=width){line=next;continue;}
      if(line){lines.push(line);line='';}
      for(const char of word){
        if(line&&font.widthOfTextAtSize(line+char,size)>width){lines.push(line);line='';}
        line+=char;
      }
    }
    lines.push(line);
  }
  return lines.length?lines:[''];
}
function drawLines(page,lines,font,size,x,top,color=INK) {
  lines.forEach((line,index)=>{
    if(line)page.drawText(line,{x,y:top-size-index*size*1.22,font,size,color});
  });
}
function fittedText(page,text,font,size,width,height,x,top,color=INK) {
  let lines=wrap(text,font,size,width);
  while(lines.length*size*1.22>height&&size>2.5){
    size*=.9;
    lines=wrap(text,font,size,width);
  }
  drawLines(page,lines,font,size,x,top,color);
}
async function embedFont(pdf,name) {
  const response=await fetch(new URL('../assets/fonts/'+name+'.ttf',import.meta.url));
  if(!response.ok)throw new Error('Písmo pro PDF se nepodařilo načíst.');
  return pdf.embedFont(await response.arrayBuffer(),{subset:true});
}
function drawSignature(page,strokes,x,y,width,height) {
  for(const stroke of strokes||[]){
    for(let i=1;i<stroke.length;i++){
      const point=([px,py])=>({x:x+px*width/100,y:y+height*(1-py/100)});
      page.drawLine({start:point(stroke[i-1]),end:point(stroke[i]),thickness:.9,color:INK});
    }
  }
}
function renderTable(page,groups,font,bold) {
  const width=814,left=14,top=528,bottom=65;
  const columns=[237,254,323],available=top-bottom;
  function rows(size){
    return groups.flatMap(group=>[
      {title:group.title.toUpperCase(),height:size*1.55+2},
      ...group.rows.map(row=>{
        const values=[row.label,row.value,[row.note,row.photos.length?'Foto: '+row.photos.join(', '):''].filter(Boolean).join(' · ')];
        const cells=values.map((value,i)=>wrap(value,font,size,columns[i]-8));
        const height=Math.max(1,...cells.map(cell=>cell.length))*size*1.22+4;
        return {cells,height};
      }),
    ]);
  }
  let size=8.2,layout=rows(size);
  while(layout.reduce((sum,row)=>sum+row.height,0)>available&&size>2.5){
    size*=.94;
    layout=rows(size);
  }
  const required=layout.reduce((sum,row)=>sum+row.height,0);
  const scale=Math.min(1,available/Math.max(1,required));
  let cursor=top;
  for(const row of layout){
    const height=row.height*scale;
    const y=cursor-height;
    page.drawRectangle({x:left,y,width,height,borderColor:LINE,borderWidth:.55,...(row.title?{color:SECTION}:{})});
    if(row.title){
      drawLines(page,[row.title],bold,size*scale,left+3,cursor-1.5);
    }else{
      let x=left;
      for(let i=0;i<columns.length;i++){
        if(i>0)page.drawLine({start:{x,y},end:{x,y:cursor},color:LINE,thickness:.5});
        drawLines(page,row.cells[i],font,size*scale,x+3,cursor-1.8,i===1?BLUE:INK);
        x+=columns[i];
      }
    }
    cursor=y;
  }
}
function protocolPage(pdf,meta,pageModel,font,bold) {
  const page=pdf.addPage(A4_LANDSCAPE);
  const top=579;
  page.drawRectangle({x:14,y:546,width:18,height:25,color:BLUE});
  page.drawRectangle({x:26,y:554,width:17,height:20,color:rgb(.13,.77,1)});
  fittedText(page,meta.company,bold,9.2,220,24,48,top);
  fittedText(page,'Záznam z místního šetření ze dne:',bold,12,247,17,282,top);
  fittedText(page,meta.date+' '+meta.time,font,9,125,20,537,top-1);
  fittedText(page,'adresa objektu: '+meta.address,font,9,360,28,282,top-23);
  fittedText(page,'Číslo: '+meta.protocol+' · část '+pageModel.number+'/2',font,8,190,18,641,top);
  fittedText(page,'Technik: '+meta.technician,font,8,190,20,641,top-22);
  page.drawLine({start:{x:14,y:536},end:{x:828,y:536},thickness:.65,color:LINE});
  renderTable(page,pageModel.groups,font,bold);
  page.drawLine({start:{x:14,y:42},end:{x:828,y:42},thickness:.55,color:LINE});
  fittedText(page,'Jméno technika: '+meta.technician,font,8.4,245,30,14,36);
  fittedText(page,meta.protocol+' · strana '+pageModel.number,font,8,220,24,606,36);
  if(pageModel.signature?.length){
    page.drawText('Podpis technika:',{x:285,y:20,size:8,font,color:INK});
    drawSignature(page,pageModel.signature,370,6,150,32);
  }
}
async function photosPage(pdf,meta,inspection,pageModel,font,bold) {
  const page=pdf.addPage(A4_PORTRAIT);
  const [width,height]=A4_PORTRAIT;
  page.drawLine({start:{x:width/2,y:0},end:{x:width/2,y:height},color:LINE,thickness:.4,dashArray:[2,3]});
  page.drawLine({start:{x:0,y:height/2},end:{x:width,y:height/2},color:LINE,thickness:.4,dashArray:[2,3]});
  if(!pageModel.photos.length){
    page.drawText('FOTODOKUMENTACE',{x:14,y:height-42,font:bold,size:16,color:INK});
    fittedText(page,'K protokolu '+meta.protocol+' nebyly pořízeny žádné fotografie.',font,11,width-28,45,14,height-58);
  }
  for(let i=0;i<pageModel.photos.length;i++){
    const photo=pageModel.photos[i];
    const x=(i%2)*width/2+14,y=height-(Math.floor(i/2)+1)*height/2+14;
    const w=width/2-28,h=height/2-28;
    const metadataHeight=101;
    const galleryWidth=w-14,galleryHeight=h-metadataHeight-14;
    page.drawRectangle({x,y,width:w,height:h,borderColor:LINE,borderWidth:.6});
    const canvas=await renderPhotoCanvas(photo);
    const jpeg=await pdf.embedJpg(canvas.toDataURL('image/jpeg',.8));
    const scale=Math.min(galleryWidth/jpeg.width,galleryHeight/jpeg.height);
    const imageWidth=jpeg.width*scale,imageHeight=jpeg.height*scale;
    page.drawImage(jpeg,{x:x+7+(galleryWidth-imageWidth)/2,y:y+metadataHeight+7+(galleryHeight-imageHeight)/2,width:imageWidth,height:imageHeight});
    page.drawRectangle({x,y,width:w,height:metadataHeight,color:rgb(.96,.96,.96),borderColor:LINE,borderWidth:.6});
    fittedText(page,photo.id+' · '+meta.protocol,bold,9.2,w-14,14,x+7,y+metadataHeight-7);
    fittedText(page,'Objekt: '+meta.address+'\nPoložka: '+photoItemLabel(inspection,photo)+'\nPopis: '+(photo.description||'Bez popisu')+'\n'+meta.date+' '+meta.technician,font,8.4,w-14,73,x+7,y+metadataHeight-24);
  }
  fittedText(page,meta.protocol+' · fotodokumentace · list '+pageModel.number+'/'+pageModel.count,font,7,width-28,10,14,10);
}
export async function renderProtocolPdf(entry,pages) {
  const pdf=await PDFDocument.create();
  pdf.registerFontkit(globalThis.fontkit);
  const font=await embedFont(pdf,'Roboto-Regular');
  const bold=await embedFont(pdf,'Roboto-Bold');
  const meta=documentMeta(entry);
  pdf.setTitle(meta.protocol);
  pdf.setAuthor(meta.company);
  // Archival views refer to their own immutable snapshot, including signing time.
  const raw=entry.completedAt||Date.parse(entry.iso+'T12:00:00Z');
  const timestamp=new Date(Number.isFinite(raw)?raw:0);
  pdf.setCreationDate(timestamp);
  pdf.setModificationDate(timestamp);
  for(const page of pages){
    if(page.kind==='protocol')protocolPage(pdf,meta,page,font,bold);
    else await photosPage(pdf,meta,entry.inspection,page,font,bold);
  }
  return new Blob([await pdf.save()],{type:'application/pdf'});
}
