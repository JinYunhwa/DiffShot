import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'
export function compare(before, after, render=true) {
 const a=PNG.sync.read(before), b=PNG.sync.read(after)
 const width=Math.max(a.width,b.width), height=Math.max(a.height,b.height)
 if(width*height>20000000)throw Error('비교 영역이 2천만 픽셀을 초과합니다.')
 const fit=img=>{
   if(img.width===width && img.height===height)return img.data
   const out=new PNG({width,height})
   PNG.bitblt(img,out,0,0,img.width,img.height,0,0)
   return out.data
 }
 const diff=render?new PNG({width,height}):null
 let count=pixelmatch(fit(a),fit(b),diff?.data??null,width,height,{
   threshold:0.1,alpha:0.32,diffColor:[255,36,100],aaColor:[218,218,218]
 })
 // Compare only the intersection for mismatched dimensions. Missing white
 // pixels must also count, even when alpha compositing makes them white.
 const w=Math.min(a.width,b.width), h=Math.min(a.height,b.height)
 const total=a.width*a.height+b.width*b.height-w*h
 if(w!==width||h!==height){
  const crop=img=>{
   const out=new PNG({width:w,height:h})
   PNG.bitblt(img,out,0,0,w,h,0,0)
   return out.data
  }
  count=total-w*h+pixelmatch(crop(a),crop(b),null,w,h,{threshold:0.1})
  if(diff)for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    if((x<a.width&&y<a.height)!==(x<b.width&&y<b.height))
      diff.data.writeUInt32BE(0xff2464ff,(y*width+x)*4)
  }
 }
 return {count,total,png:render?PNG.sync.write(diff):undefined}
}
