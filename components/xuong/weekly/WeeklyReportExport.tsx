"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import type { EmailReport, ReportChart } from "@/lib/xuong/weekly/emailReport";
import type { renderWorkshopChart } from "./workshopReportCharts";

export { teamEmailReport, xuongEmailReport } from "@/lib/xuong/weekly/emailReport";

const WIDTH = 1200;
const HEIGHT = 1540;
const SCALE = 2;
const MARGIN = 30;
const RIGHT = WIDTH - MARGIN;
const PAPER = "#eaf0f5";
const INK = "#19334b";
const DARK = "#0c2944";
const MUTED = "#496477";
const LINE = "#d5e4ed";
const font = (n: number, weight = 400) => `${weight} ${n}px "Segoe UI", Arial, sans-serif`;
const number = (n: number) => n.toLocaleString("vi-VN", { maximumFractionDigits: 1 });

const getContext = (canvas: HTMLCanvasElement) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Không tạo được hình ảnh báo cáo.");
  return ctx;
};

function wrap(ctx: CanvasRenderingContext2D, value: string, width: number, style: string): string[] {
  ctx.font = style;
  const result: string[] = [];
  for (const paragraph of value.split(/\r?\n/)) {
    let text = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (text && ctx.measureText(text + " " + word).width > width) { result.push(text); text = ""; }
      if (ctx.measureText(word).width > width) {
        let piece = "";
        for (const ch of word) {
          if (ctx.measureText(piece + ch).width > width) { result.push(piece); piece = ""; }
          piece += ch;
        }
        text = piece;
      } else text = text ? text + " " + word : word;
    }
    result.push(text);
  }
  return result;
}
function clipped(ctx: CanvasRenderingContext2D,value: string,width: number,style: string) {
  const lines=wrap(ctx,value,width,style);
  if(lines.length<=1)return lines[0]??"";
  let first=lines[0];
  while(first && ctx.measureText(first+"…").width>width)first=first.slice(0,-1);
  return first+"…";
}
const rect = (ctx: CanvasRenderingContext2D, x:number,y:number,w:number,h:number,color:string) => {
  ctx.fillStyle=color;ctx.fillRect(x,y,w,h);
};
const text = (ctx:CanvasRenderingContext2D, value:string,x:number,y:number,style:string,color=INK,align:CanvasTextAlign="left") => {
  ctx.font=style;ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(value,x,y);ctx.textAlign="left";
};
function rounded(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,color:string,r=10) {
  ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=color;ctx.fill();
}
function rule(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,color=LINE){
  rect(ctx,x,y,w,1,color);
}
function drawMetrics(ctx: CanvasRenderingContext2D, metrics: NonNullable<ReportChart["metrics"]>, x: number, y: number, width: number) {
  const col = width / metrics.length;
  metrics.forEach(({label,value,tone},i) => {
    const left = x + col*i;
    if (i) rect(ctx,left,y,1,46,LINE);
    text(ctx,value,left+col/2,y+24,font(col < 120 ? 24 : 29,750),tone==="accent"?"#087e74":tone==="warning"?"#a74916":DARK,"center");
    wrap(ctx,label,col-10,font(12,500)).slice(0,2).forEach((v,j)=>text(ctx,v,left+col/2,y+42+j*14,font(12,500),MUTED,"center"));
  });
}
const chartValue = (n:number,suffix?:string)=>number(n)+(suffix??"");
const BAR_DONE = "#087e74";

function drawChart(ctx:CanvasRenderingContext2D,chart:ReportChart,x:number,y:number,w:number,h:number) {
  rounded(ctx,x,y,w,h,"#fff",12);
  text(ctx,clipped(ctx,chart.title,w-34,font(19,700)),x+17,y+26,font(19,700),DARK);
  if(chart.metrics?.length){
    drawMetrics(ctx,chart.metrics,x+12,y+38,w-24);
    rule(ctx,x+12,y+96,w-24);
    y+=76;
    h-=76;
  }
  const captions=chart.caption?wrap(ctx,chart.caption,w-34,font(13,600)).slice(0,2):[];
  captions.forEach((v,i)=>text(ctx,v,x+17,y+45+i*17,font(13,600),MUTED));
  const captionOffset=captions.length*17;
  const hasData=chart.series.some(s=>s.values.some(v=>v!=null));
  if(!hasData){text(ctx,"Chưa có số liệu",x+w/2,y+h/2,font(17),MUTED,"center");return;}
  if(chart.kind==="donut"){
    const totals=chart.series.map(s=>s.values.reduce<number>((sum,v)=>sum+(v??0),0)),total=totals.reduce((a,b)=>a+b,0);
    const narrow=w<280;
    const cx=x+w*.5*(narrow?1:.58),cy=narrow?y+86:y+(h+captionOffset)*.55,r=narrow?40:Math.min(76,(h-captionOffset-60)/2);
    let angle=-Math.PI/2;
    ctx.lineWidth=narrow?16:29;
    ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.strokeStyle=LINE;ctx.stroke();
    totals.forEach((v,i)=>{if(!total||!v)return;const end=angle+v/total*Math.PI*2;ctx.beginPath();ctx.arc(cx,cy,r,angle,end);ctx.strokeStyle=chart.series[i].color;ctx.stroke();angle=end;});
    text(ctx,number(total),cx,cy+5,font(narrow?25:38,700),DARK,"center");
    if(!narrow)text(ctx,"Tổng SCĐX",cx,cy+24,font(13),MUTED,"center");
    chart.series.forEach((s,i)=>{
      if(narrow && totals[i] === 0 && i === 3) return;
      const lx=narrow?x+14:x+w*.53,ly=narrow?y+150+i*18:y+66+captionOffset+i*27;
      rounded(ctx,lx,ly-12,10,10,s.color,3);
      text(ctx,clipped(ctx,s.label,narrow?w-60:w*.35,font(narrow?12:14,600)),lx+15,ly-2,font(narrow?12:14,600),MUTED);
      text(ctx,number(totals[i]),x+w-20,ly-2,font(17,700),INK,"right");
    });
    return;
  }
  const maxRaw=Math.max(1,...chart.series.flatMap(s=>s.values.map(v=>v??0)));
  if(chart.kind==="horizontal"){
    const values=chart.series[0]?.values??[], n=chart.labels.length;
    const barX=x+w*.48,barW=w*.39, rowH=Math.min(32,(h-67)/Math.max(n,1));
    chart.labels.forEach((label,i)=>{
      const yy=y+56+i*rowH;
      text(ctx,clipped(ctx,label,w*.43,font(13)),x+17,yy+8,font(13),INK);
      rounded(ctx,barX,yy-5,barW,12,LINE,4);
      rounded(ctx,barX,yy-5,Math.max(0,barW*(values[i]??0)/maxRaw),12,chart.series[0].color,4);
      text(ctx,number(values[i]??0),x+w-15,yy+7,font(14,700),INK,"right");
    });return;
  }
  const legendY=y+(chart.title?50:16)+captionOffset;
  let lx=x+17;
  const legendFont=font(w<280?11:12,600);
  chart.series.forEach(series=>{
    rounded(ctx,lx,legendY-9,9,9,series.color,2);
    text(ctx,series.label,lx+13,legendY,legendFont,MUTED);
    ctx.font=legendFont;lx+=ctx.measureText(series.label).width+(w<280?20:31);
  });
  const targetStep=Math.max(1,maxRaw/4);
  const magnitude=10**Math.floor(Math.log10(targetStep));
  const tick=([1,2,2.5,5,10].find(v=>v*magnitude>=targetStep)??10)*magnitude;
  const max=chart.suffix==="%"?Math.max(100,Math.ceil(maxRaw/25)*25):Math.ceil(tick)*4;
  const left=x+(w<280?32:45);
  const right=x+w-13;
  const top=y+(chart.title?67:37)+captionOffset;
  const bottom=y+h-25,plotH=bottom-top;
  const count=chart.labels.length,groupW=(right-left)/Math.max(1,count);
  if(chart.focus!=null&&chart.focus>=0) rounded(ctx,left+chart.focus*groupW+1,top-12,groupW-2,bottom-top+31,"#e2f1ef",5);
  for(let i=0;i<=4;i++){
    const v=max*i/4,yy=bottom-plotH*i/4;
    rule(ctx,left,yy,right-left,"#e4edeb");
    text(ctx,chartValue(v,chart.suffix),left-7,yy+4,font(11),MUTED,"right");
  }
  chart.labels.forEach((label,i)=>{
    const center=left+(i+.5)*groupW;
    const weight=chart.focus===i?700:500;
    ctx.font=font(12,weight);
    const size=Math.max(8,Math.min(12,Math.floor(12*(groupW-4)/Math.max(1,ctx.measureText(label).width))));
    text(ctx,clipped(ctx,label,groupW-3,font(size,weight)),center,bottom+16,font(size,weight),chart.focus===i?"#087e74":MUTED,"center");
  });
  if(chart.kind==="line"){
    for(const s of chart.series){
      ctx.beginPath();ctx.strokeStyle=s.color;ctx.lineWidth=3;
      let started=false;
      s.values.forEach((v,i)=>{
        if(v==null){started=false;return;}
        const xx=left+(i+.5)*groupW,yy=bottom-v/max*plotH;
        if(started)ctx.lineTo(xx,yy);else ctx.moveTo(xx,yy);
        started=true;
      });ctx.stroke();
      s.values.forEach((v,i)=>{if(v==null)return;const xx=left+(i+.5)*groupW,yy=bottom-v/max*plotH;ctx.beginPath();ctx.arc(xx,yy,4,0,Math.PI*2);ctx.fillStyle=s.color;ctx.fill();text(ctx,chartValue(v,chart.suffix),xx,yy-9,font(11,600),INK,"center");});
    }return;
  }
  const bars=chart.series.length,bw=Math.min(24,(groupW-10)/Math.max(bars,1));
  chart.labels.forEach((_,i)=>{
    const center=left+(i+.5)*groupW;
    chart.series.forEach((s,j)=>{
      const v=s.values[i];if(v==null)return;
      const height=Math.max(0,v/max*plotH),xx=center-(bars*bw)/2+j*bw;
      const color=s.color;
      rounded(ctx,xx+1,bottom-height,Math.max(1,bw-2),height,color,2.5);
      if(count<=7)text(ctx,chartValue(v,chart.suffix),xx+bw/2,bottom-height-5,font(11,700),color,"center");
    });
  });

}

type Page = { canvas:HTMLCanvasElement;ctx:CanvasRenderingContext2D;y:number };
const canvasBlob = (canvas:HTMLCanvasElement) => new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Không tạo được PNG.")),"image/png"));
const crop = (canvas:HTMLCanvasElement,height:number,scale=SCALE) => {
  const out=document.createElement("canvas");out.width=canvas.width;out.height=Math.ceil(height*scale);
  getContext(out).drawImage(canvas,0,0);return out;
};

async function loadPhotos(report:EmailReport):Promise<Map<string,HTMLImageElement>> {
  const urls=[...new Set(report.sections.flatMap(s=>s.lines.flatMap(r=>r.photo?[r.photo]:[])))];
  if(report.layout==="workshop") urls.push("/brand/pvcfc-logo.png");
  const results=await Promise.all(urls.map(url=>new Promise<readonly [string,HTMLImageElement|null]>(resolve=>{
    const img = new Image();
    img.crossOrigin="anonymous";img.referrerPolicy="no-referrer";
    const timer=window.setTimeout(()=>resolve([url,null]),2500);
    img.onload=()=>{window.clearTimeout(timer);resolve([url,img]);};
    img.onerror=()=>{window.clearTimeout(timer);resolve([url,null]);};
    img.src=url;
  })));
  return new Map(results.flatMap(([url,img])=>img?[[url,img] as const]:[]));
}

/** Draw separate bounded canvases so long reports don't exceed the browser canvas limit. */
function drawPages(report:EmailReport,photos:Map<string,HTMLImageElement>,renderChart?:typeof renderWorkshopChart,continuousHeight=0):HTMLCanvasElement[] {
  const height=continuousHeight||HEIGHT;
  const scale=continuousHeight ? Math.min(SCALE,16000/height,Math.sqrt(32_000_000/(WIDTH*height))) : SCALE;
  const bottom=height-42;
  const pages:HTMLCanvasElement[]=[];
  const workshop=report.layout==="workshop";
  function create(first:boolean):Page {
    const headerHeight=workshop?(first?80:47):(first?124:86);
    const canvas=document.createElement("canvas");canvas.width=Math.floor(WIDTH*scale);canvas.height=Math.ceil(height*scale);
    const ctx=getContext(canvas);ctx.scale(scale,scale);
    rect(ctx,0,0,WIDTH,height,PAPER);
    if(workshop){
      const gradient=ctx.createLinearGradient(0,0,WIDTH,0);
      gradient.addColorStop(0,"#102a45");gradient.addColorStop(1,"#085762");
      ctx.fillStyle=gradient;ctx.fillRect(0,0,WIDTH,headerHeight);
    }else rect(ctx,0,0,WIDTH,first?124:86,DARK);
    if(workshop){
      const logo=photos.get("/brand/pvcfc-logo.png");
      if(logo){
        const maxW=first?127:80,maxH=first?58:34;
        const ratio=Math.min((maxW-12)/logo.naturalWidth,(maxH-12)/logo.naturalHeight);
        const w=logo.naturalWidth*ratio,h=logo.naturalHeight*ratio;
        rounded(ctx,MARGIN,(headerHeight-maxH)/2,maxW,maxH,"#fff",5);
        ctx.drawImage(logo,MARGIN+(maxW-w)/2,(headerHeight-h)/2,w,h);
      }
      const titleX=MARGIN+(first?144:97),periodX=WIDTH-163;
      if(first){
        ctx.save();
        ctx.translate(WIDTH-500,1);
        ctx.strokeStyle="rgba(130,213,209,.23)";ctx.lineWidth=1.15;
        ctx.beginPath();
        ctx.moveTo(0,77);ctx.lineTo(0,66);ctx.lineTo(28,66);ctx.lineTo(28,50);ctx.lineTo(45,43);ctx.lineTo(57,43);ctx.lineTo(70,50);ctx.lineTo(70,77);
        ctx.moveTo(78,77);ctx.lineTo(78,38);ctx.lineTo(88,31);ctx.lineTo(88,14);ctx.lineTo(97,14);ctx.lineTo(97,31);ctx.lineTo(106,38);ctx.lineTo(106,77);
        ctx.moveTo(117,77);ctx.lineTo(117,52);ctx.lineTo(129,44);ctx.lineTo(143,52);ctx.lineTo(143,77);
        ctx.moveTo(156,77);ctx.lineTo(156,28);ctx.lineTo(162,19);ctx.lineTo(162,9);ctx.lineTo(169,9);ctx.lineTo(169,19);ctx.lineTo(176,28);ctx.lineTo(176,77);
        ctx.moveTo(187,77);ctx.lineTo(187,54);ctx.lineTo(216,54);ctx.lineTo(216,77);
        ctx.moveTo(226,77);ctx.lineTo(226,48);ctx.lineTo(238,41);ctx.lineTo(265,41);ctx.lineTo(278,48);ctx.lineTo(278,77);
        ctx.moveTo(288,77);ctx.lineTo(288,25);ctx.lineTo(298,25);ctx.lineTo(298,77);
        ctx.moveTo(308,77);ctx.lineTo(308,58);ctx.lineTo(314,58);ctx.bezierCurveTo(314,40,337,40,337,58);ctx.lineTo(343,58);ctx.lineTo(343,77);
        ctx.moveTo(0,77);ctx.lineTo(351,77);ctx.moveTo(8,72);ctx.lineTo(351,72);ctx.stroke();ctx.restore();
      }
      text(ctx,report.title,titleX,first?28:17,font(first?13:10,750),"#99e1dd");
      text(ctx,clipped(ctx,report.subtitle,periodX-titleX-22,font(first?25:15,750)),titleX,first?60:35,font(first?25:15,750),"#fff");
      rect(ctx,periodX-13,first?19:9,1,first?45:30,"#4e8792");
      text(ctx,"KỲ BÁO CÁO",periodX,first?34:17,font(first?10:8,750),"#aadee0");
      text(ctx,report.period??"",periodX,first?56:34,font(first?17:12,650),"#fff");
    }else{
      text(ctx,"XƯỞNG ĐIỀU KHIỂN",MARGIN,25,font(14,700),"#a7e2d3");
      text(ctx,clipped(ctx,report.title,WIDTH-60,font(first?34:27,700)),MARGIN,first?67:52,font(first?34:27,700),"#fff");
      text(ctx,clipped(ctx,report.subtitle,WIDTH-60,font(17)),MARGIN,first?103:75,font(17),"#d6f0e9");
    }
    return {canvas,ctx,y:headerHeight+(workshop?14:16)};
  }
  let page=create(true);
  function finish(){
    const y=Math.min(height-8,page.y+19);
    rule(page.ctx,MARGIN,y-12,WIDTH-2*MARGIN);
    text(page.ctx,"Báo cáo tuần · Dữ liệu Cổng Xưởng",MARGIN,y+3,font(12),MUTED);
    text(page.ctx,continuousHeight?report.subtitle:`Trang ${pages.length+1}`,RIGHT,y+3,font(11,600),MUTED,"right");
    pages.push(crop(page.canvas,Math.min(height,y+14),scale));
  }
  function newPage(){finish();page=create(false);}
  function ensure(height:number){if(page.y+height>bottom)newPage();}
  function heading(title:string,continuation=false){
    ensure(73);
    rounded(page.ctx,MARGIN,page.y,WIDTH-2*MARGIN,35,"#dceee8",7);
    text(page.ctx,clipped(page.ctx,title+(continuation?" · tiếp theo":""),WIDTH-2*MARGIN-28,font(20,700)),MARGIN+13,page.y+24,font(20,700),DARK);
    page.y+=41;
  }
  if(!workshop){
  const summary=wrap(page.ctx,report.summary,WIDTH-2*MARGIN-25,font(17,600));
  rounded(page.ctx,MARGIN,page.y,WIDTH-2*MARGIN,summary.length*25+20,"#fff");
  summary.forEach((l,i)=>text(page.ctx,l,MARGIN+13,page.y+25+i*25,font(17,600),DARK));
  page.y+=summary.length*25+31;
  const mw=(WIDTH-2*MARGIN-36)/4;
  report.metrics.forEach((m,i)=>{
    const x=MARGIN+i*(mw+12);
    rounded(page.ctx,x,page.y,mw,121,"#fff",12);rect(page.ctx,x+4,page.y+9,4,103,"#16a085");
    text(page.ctx,clipped(page.ctx,m.label,mw-32,font(15,700)),x+15,page.y+28,font(15,700),MUTED);
    text(page.ctx,m.value,x+15,page.y+72,font(33,700),DARK);
    wrap(page.ctx,m.detail,mw-30,font(14)).slice(0,2).forEach((v,j)=>text(page.ctx,v,x+15,page.y+94+j*17,font(14),MUTED));
  });
  if(report.metrics.length) page.y+=137;

  }

  // Chart rows are always kept intact on a page, including legends and axes.
  const charts=report.charts.flatMap(c=>c.kind==="horizontal"&&c.labels.length>7
    ?Array.from({length:Math.ceil(c.labels.length/7)},(_,i)=>({...c,title:c.title+(i?" · tiếp theo":""),labels:c.labels.slice(i*7,i*7+7),series:c.series.map(s=>({...s,values:s.values.slice(i*7,i*7+7)}))})): [c]);
  const chartW=(WIDTH-2*MARGIN-14)/2,chartH=282;
  // Full rows: every title/detail line is wrapped; long items continue on another page.
  function renderSection(section: EmailReport["sections"][number]) {
    heading(section.title);
    if(!section.lines.length){
      rounded(page.ctx,MARGIN,page.y,WIDTH-2*MARGIN,36,"#fff",6);
      text(page.ctx,"Không có mục báo cáo",MARGIN+13,page.y+24,font(15),MUTED);page.y+=47;return;
    }
    section.lines.forEach((r,index)=>{
      const labelLines=wrap(page.ctx,`${index+1}. ${r.label||"Hạng mục"}`,342,font(17,700));
      const detailLines=wrap(page.ctx,r.detail||"—",735,font(16));
      const pic=r.photo?photos.get(r.photo):undefined;
      let at=0;
      const length=Math.max(labelLines.length,detailLines.length,1);
      while(at<length){
        if(page.y+65>bottom){newPage();heading(section.title,true);}
        const reserve=(r.pct!=null?27:0)+(pic?158:0);
        const available=Math.floor((bottom-page.y-30-reserve)/23);
        if(available<1){newPage();heading(section.title,true);continue;}
        const take=Math.min(length-at,available);
        const end=at+take===length;
        const progress=end&&r.pct!=null?27:0;
        const photoHeight=end&&pic?158:0;
        const h=take*23+20+progress+photoHeight;
        rounded(page.ctx,MARGIN,page.y,WIDTH-2*MARGIN,h,index%2?"#f8fbfa":"#fff",6);
        rect(page.ctx,MARGIN+365,page.y+8,1,h-16,LINE);
        labelLines.slice(at,at+take).forEach((v,i)=>text(page.ctx,v,MARGIN+13,page.y+23+i*23,font(17,700),INK));
        if(at>0&&at>=labelLines.length)text(page.ctx,"(tiếp theo)",MARGIN+13,page.y+23,font(14),MUTED);
        detailLines.slice(at,at+take).forEach((v,i)=>text(page.ctx,v,MARGIN+382,page.y+23+i*23,font(16),INK));
        if(progress&&r.pct!=null){
          const yy=page.y+take*23+16;
          rounded(page.ctx,MARGIN+13,yy,270,8,LINE,4);
          rounded(page.ctx,MARGIN+13,yy,270*Math.min(100,Math.max(0,r.pct))/100,8,r.pct>=100?"#16a085":blueColor,4);
          text(page.ctx,`${number(r.pct)}%`,MARGIN+331,yy+9,font(14,700),DARK,"right");
        }
        if(photoHeight&&pic){
          const scale=Math.min(340/pic.naturalWidth,145/pic.naturalHeight);
          page.ctx.drawImage(pic,MARGIN+382,page.y+h-151,pic.naturalWidth*scale,pic.naturalHeight*scale);
        }
        page.y+=h+5;at+=take;
        if(at<length){newPage();heading(section.title,true);}
      }
    });
    page.y+=8;
  }
  function workshopTable(section: EmailReport["sections"][number]) {
    const table=section.table;
    if(!table)return renderSection(section);
    const full=WIDTH-2*MARGIN;
    const cols=table.columns.map(c=>({...c,w:(full-32)*c.width/100}));
    const bg=table.dark?"#133c52":"#fff", alt=table.dark?"#16455a":"#f5f9fc";
    const bodyColor=table.dark?"#e8f4fb":INK;
    const project=cols.length===3 && !table.dark;
    function header(continued=false){
      ensure(106);
      if(table!.dark){
        rounded(page.ctx,MARGIN,page.y,full,43,"#102f46",7);
        text(page.ctx,section.title+(continued?" · tiếp theo":""),MARGIN+15,page.y+28,font(20,750),"#fff");
        text(page.ctx,"THỜI GIAN HOÀN THÀNH",RIGHT-17,page.y+26,font(10,750),"#aee1e1","right");
        page.y+=43;
        return;
      }
      rounded(page.ctx,MARGIN,page.y+2,4,21,"#087e74",2);
      text(page.ctx,clipped(page.ctx,section.title+(continued?" · tiếp theo":""),full-155,font(20,750)),MARGIN+15,page.y+20,font(20,750),DARK);
      text(page.ctx,`${table!.rows.length} hạng mục`,RIGHT,page.y+20,font(12,600),MUTED,"right");
      page.y+=33;
      rounded(page.ctx,MARGIN,page.y,full,31,project?"#fff":"#dcebf3",6);
      let x=MARGIN+38;
      for(const c of cols){text(page.ctx,clipped(page.ctx,project?c.label.toLocaleUpperCase("vi"):c.label,c.w-14,font(12,700)),x,page.y+20,font(12,700),project?"#08766c":DARK);x+=c.w;}
      page.y+=32;
    }
    header();
    if(!table.rows.length){
      rounded(page.ctx,MARGIN,page.y,full,36,bg,6);
      text(page.ctx,"Không có mục báo cáo",MARGIN+14,page.y+23,font(14),bodyColor);page.y+=48;return;
    }
    table.rows.forEach((row,index)=>{
      const vFont=(i:number)=>font(project&&i===2?21:13,i===0&&!table.dark||i===cols.length-1?700:500);
      const cells=cols.map((c,i)=>wrap(page.ctx,row[i]||"—",c.w-16,vFont(i)));
      const length=Math.max(...cells.map(ls=>ls.length));
      let at=0;
      while(at<length){
        const left=Math.floor((bottom-page.y-14)/19);
        if(left<1 || (!at && length>left && length<48)){newPage();header(true);continue;}
        const take=Math.min(length-at,left),height=Math.max(project?52:0,take*19+14);
        rect(page.ctx,MARGIN,page.y,full,height,project?"#fff":index%2?alt:bg);
        rule(page.ctx,MARGIN+13,page.y+height-1,full-26,table.dark?"#285569":LINE);
        if(!project)text(page.ctx,at?"":String(index+1).padStart(2,"0"),MARGIN+12,page.y+20,font(11,650),table.dark?"#aee1e1":MUTED);
        let x=MARGIN+38;
        cells.forEach((ls,i)=>{
          const color=i!==cols.length-1?bodyColor:table.dark?"#9ee1d8":table.accent==="warning"?"#974119":"#08766c";
          ls.slice(at,at+take).forEach((v,j)=>{
            const centered=project&&i===2,align=centered?"center":table.dark&&i===1?"right":"left";
            text(page.ctx,v,align==="center"?x+cols[i].w/2:align==="right"?RIGHT-16:x,page.y+(centered?height/2+6:19+j*19),vFont(i),color,align);
          });
          x+=cols[i].w;
        });
        page.y+=height;at+=take;
        if(at<length){newPage();header(true);}
      }
    });
    page.y+=15;
  }
  if(workshop&&charts.length===5){
    const gap=13, leftW=(WIDTH-2*MARGIN-gap)*.395, rightW=WIDTH-2*MARGIN-gap-leftW, rightX=MARGIN+leftW+gap;
    const blockH=284, head=92;
    function card(x:number,y:number,w:number,h:number){
      rounded(page.ctx,x,y+2,w,h,"#d8e5ec",11);
      rounded(page.ctx,x,y,w,h,"#fff",11);
    }
    function cover(chart:ReportChart,x:number,y:number,w:number,title=chart.title,extend=0){
      card(x,y,w,blockH+extend);
      const badge=chart.periodBadge;
      if(badge){
        rounded(page.ctx,x+w-109,y+10,94,23,"#dff1ef",12);
        text(page.ctx,badge,x+w-62,y+26,font(11,750),BAR_DONE,"center");
      }
      const annual=chart.annualLabel;
      if(annual){
        const left=w*.32;
        text(page.ctx,annual,x+17,y+24,font(11,750),BAR_DONE);
        text(page.ctx,title,x+17,y+47,font(18,750),DARK);
        drawMetrics(page.ctx,chart.metrics??[],x+left,y+12,w-left-13);
        rule(page.ctx,x+15,y+66,w-30);
      }else{
        text(page.ctx,title,x+17,y+28,font(20,750),DARK);
        drawMetrics(page.ctx,chart.metrics??[],x+13,y+41,w-26);
        rule(page.ctx,x+15,y+head,w-30);
      }
    }
    function noteStrip(chart:ReportChart,x:number,y:number,w:number,label="",additional=0){
      const style=font(10,500);
      const labelWidth=label?163:0;
      const noteLines=wrap(page.ctx,chart.note??"",w-labelWidth-40,style);
      rounded(page.ctx,x+12,y,w-24,22+additional,"#ecf3f6",5);
      if(label)text(page.ctx,label,x+19,y+15,font(11,700),DARK);
      noteLines.forEach((note,i)=>text(page.ctx,note,label?x+w-20:x+w/2,y+15+i*13,style,MUTED,label?"right":"center"));
    }
    if (!renderChart) throw new Error("Không tải được biểu đồ báo cáo Xưởng.");
    const drawPlot = (chart:ReportChart,x:number,y:number,w:number,h:number) => {
      const canvas = renderChart(chart,Math.floor(w),Math.floor(h),scale);
      page.ctx.drawImage(canvas,x,y,w,h);
    };
    const [pm, pmYear, pie, scWeek, scYear] = charts;
    const extra=Math.max(0,wrap(page.ctx,pm.note??"",leftW-203,font(10,500)).length-1)*13;
    ensure(blockH*2+gap+extra+25);
    let top=page.y;
    cover(pm,MARGIN,top,leftW,pm.title,extra);
    text(page.ctx,"Hạng mục đã thực hiện theo tuần",MARGIN+17,top+112,font(13,700),DARK);
    text(page.ctx,pm.caption??"",MARGIN+leftW-15,top+112,font(11,650),BAR_DONE,"right");
    drawPlot(pm,MARGIN+11,top+119,leftW-22,blockH-153);
    noteStrip(pm,MARGIN,top+blockH-28,leftW,"BDĐK tồn đọng trong tháng",extra);
    cover(pmYear,rightX,top,rightW,pmYear.title,extra);
    drawPlot(pmYear,rightX+13,top+75,rightW-26,blockH+extra-82);
    top+=blockH+extra+gap;
    cover(pie,MARGIN,top,leftW,"Sửa chữa đột xuất");
    const pieW=leftW*.515;
    rect(page.ctx,MARGIN+pieW,top+104,1,blockH-139,LINE);
    text(page.ctx,pie.title,MARGIN+17,top+115,font(17,700),DARK);
    text(page.ctx,scWeek.title,MARGIN+pieW+13,top+115,font(17,700),DARK);
    drawPlot(pie,MARGIN+11,top+122,pieW-18,blockH-155);
    drawPlot(scWeek,MARGIN+pieW+10,top+121,leftW-pieW-19,blockH-154);
    noteStrip(pie,MARGIN,top+blockH-28,leftW);
    cover(scYear,rightX,top,rightW);
    drawPlot(scYear,rightX+13,top+75,rightW-26,blockH-82);
    page.y=top+blockH+8;
    const summaryRows=wrap(page.ctx,report.summary,WIDTH-2*MARGIN,font(10,500));
    summaryRows.forEach((row,i)=>text(page.ctx,row,MARGIN,page.y+11+i*13,font(10,500),MUTED));
    page.y+=summaryRows.length*13+19;
    report.sections.forEach(workshopTable);
  }else{
  for(let i=0;i<charts.length;i+=2){
    ensure(chartH+14);
    drawChart(page.ctx,charts[i],MARGIN,page.y,chartW,chartH);
    if(charts[i+1])drawChart(page.ctx,charts[i+1],MARGIN+chartW+14,page.y,chartW,chartH);
    page.y+=chartH+14;
  }

    report.sections.forEach(renderSection);
  }
  finish();
  return pages;
}
const blueColor="#3b82f6";

type Prepared = {pages:HTMLCanvasElement[]; combined:HTMLCanvasElement|null};
async function prepare(report:EmailReport):Promise<Prepared> {
  const [photos, charts] = await Promise.all([
    loadPhotos(report),
    report.layout === "workshop" ? import("./workshopReportCharts") : undefined,
  ]);
  const pages=drawPages(report,photos,charts?.renderWorkshopChart);
  if(report.layout==="workshop"){
    // The email image is one continuous dashboard. PDFs keep page and column headers.
    const estimate=Math.ceil(pages.reduce((sum,p)=>sum+p.height/SCALE,0))+70;
    if(estimate<=8000){
      const [continuous,...rest]=drawPages(report,photos,charts?.renderWorkshopChart,estimate);
      if(continuous&&!rest.length)return {pages,combined:continuous};
    }
    return {pages,combined:null};
  }
  const total=pages.reduce((sum,p)=>sum+p.height,0)+Math.max(0,pages.length-1)*12*SCALE;
  // Keep full-size text in long images; use individual pages when a single canvas would be too large.
  const ratio=Math.min(1,16000/total,Math.sqrt(32_000_000/(WIDTH*SCALE*total)));
  if(ratio<0.5)return {pages,combined:null};
  const combined=document.createElement("canvas");combined.width=Math.floor(WIDTH*SCALE*ratio);combined.height=Math.ceil(total*ratio);
  const ctx=getContext(combined);rect(ctx,0,0,combined.width,combined.height,PAPER);
  let y=0;
  for(const p of pages){const h=p.height*ratio;ctx.drawImage(p,0,y,combined.width,h);y+=h+12*SCALE*ratio;}
  return {pages,combined};
}
function download(blob:Blob,name:string){
  const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download=name;link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}

/** PNGs are already compressed. A stored ZIP avoids browser limits on multiple automatic downloads. */
async function pageZip(pages:HTMLCanvasElement[],fileName:string):Promise<Blob>{
  const parts:BlobPart[]=[],central:BlobPart[]=[];
  let offset=0,centralSize=0;
  for(let i=0;i<pages.length;i++){
    const bytes=new Uint8Array(await (await canvasBlob(pages[i])).arrayBuffer());
    const name=new TextEncoder().encode(`${fileName}-trang-${i+1}.png`);
    let crc=0xffffffff;
    for(const b of bytes){crc^=b;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
    crc=(crc^0xffffffff)>>>0;
    const local=new Uint8Array(30),l=new DataView(local.buffer);
    l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint32(14,crc,true);l.setUint32(18,bytes.length,true);l.setUint32(22,bytes.length,true);l.setUint16(26,name.length,true);
    const entry=new Uint8Array(46),e=new DataView(entry.buffer);
    e.setUint32(0,0x02014b50,true);e.setUint16(4,20,true);e.setUint16(6,20,true);e.setUint32(16,crc,true);e.setUint32(20,bytes.length,true);e.setUint32(24,bytes.length,true);e.setUint16(28,name.length,true);e.setUint32(42,offset,true);
    parts.push(local,name,bytes);central.push(entry,name);offset+=local.length+name.length+bytes.length;centralSize+=entry.length+name.length;
  }
  const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,pages.length,true);v.setUint16(10,pages.length,true);v.setUint32(12,centralSize,true);v.setUint32(16,offset,true);
  return new Blob([...parts,...central,end],{type:"application/zip"});
}

async function printPages(pages:HTMLCanvasElement[],title:string){
  const frame=document.createElement("iframe");
  frame.style.cssText="position:fixed;width:0;height:0;border:0;right:0;bottom:0";document.body.appendChild(frame);
  try{
    const doc=frame.contentDocument;if(!doc)throw new Error("Không mở được bản in.");
    const style=doc.createElement("style");
    style.textContent="@page{size:A4 portrait;margin:8mm}body{margin:0}img{width:100%;display:block;break-inside:avoid}img:not(:last-child){break-after:page}";
    doc.head.append(style);
    const images=pages.map(page=>{const img=doc.createElement("img");img.alt=title;img.src=page.toDataURL("image/png");doc.body.append(img);return img;});
    await Promise.all(images.map(img=>img.decode()));
    const win=frame.contentWindow;if(!win)throw new Error("Không mở được bản in.");
    win.onafterprint=()=>frame.remove();win.focus();win.print();
  }catch(e){frame.remove();throw e;}
}

export const WeeklyReportExport=({report,fileName}:{report:EmailReport;fileName:string}):React.ReactElement=>{
  const [error,setError]=useState("");
  const [copied,setCopied]=useState(false);
  const [busy,setBusy]=useState(false);
  const [paged,setPaged]=useState<HTMLCanvasElement[]>([]);
  const [selected,setSelected]=useState(0);
  const run=async(kind:"download"|"copy"|"print")=>{
    setError("");setCopied(false);setBusy(true);setPaged([]);
    let oversized=false;
    try{
      const prepared=prepare(report);
      if(kind==="copy"){
        if(!navigator.clipboard||typeof ClipboardItem==="undefined")throw new Error("Trình duyệt chưa hỗ trợ sao chép ảnh. Dùng Tải PNG.");
        await navigator.clipboard.write([new ClipboardItem({"image/png":prepared.then(async result=>{
          if(!result.combined){oversized=true;setPaged(result.pages);setSelected(0);throw new Error("Báo cáo dài. Chọn trang để sao chép hoặc tải toàn bộ PNG.");}
          return canvasBlob(result.combined);
        })})]);
        setCopied(true);
      }else{
        const {pages,combined}=await prepared;
        if(kind==="print")await printPages(pages,report.title);
        else if(combined)download(await canvasBlob(combined),fileName+".png");
        else {download(await pageZip(pages,fileName),fileName+"-cac-trang.zip");setPaged(pages);setSelected(0);}
      }
    }catch(e){setError(oversized?"Báo cáo dài. Chọn từng trang để sao chép hoặc tải toàn bộ PNG.":e instanceof Error?e.message:"Không xuất được báo cáo.");}finally{setBusy(false);}
  };
  return <>
    <Button disabled={busy} size="sm" variant="secondary" onClick={()=>void run("download")}>Tải PNG</Button>
    <Button disabled={busy} size="sm" variant="secondary" onClick={()=>void run("copy")}>{copied?"Đã sao chép":"Sao chép ảnh"}</Button>
    <Button disabled={busy} size="sm" variant="secondary" onClick={()=>void run("print")}>In PDF</Button>
    {paged.length>0?<div className="flex items-center gap-1 text-xs">
      <span>Báo cáo dài · {paged.length} ảnh</span><select aria-label="Trang PNG" className="v10-select" value={selected} onChange={e=>setSelected(Number(e.target.value))}>{paged.map((_,i)=><option key={i} value={i}>Trang {i+1}/{paged.length}</option>)}</select>
      <Button size="sm" variant="secondary" onClick={()=>void canvasBlob(paged[selected]).then(b=>download(b,`${fileName}-trang-${selected+1}.png`))}>Tải trang</Button>
      <Button size="sm" variant="secondary" onClick={()=>void navigator.clipboard.write([new ClipboardItem({"image/png":canvasBlob(paged[selected])})]).then(()=>setCopied(true)).catch(()=>setError("Không sao chép được. Dùng Tải trang."))}>Sao chép trang</Button>
    </div>:null}
    {error?<span role="alert" className="text-xs text-red-600">{error}</span>:null}
  </>;
};
