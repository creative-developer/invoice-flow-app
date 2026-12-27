/**
 * @schema 2.11
 * @input digits: string = "50005029"
 * @input ink: color = #0E322B
 */
const digits = String(pencil.input.digits)
const runs = [1,1,1,2]
for(let i=0;i<digits.length;i++){
 const digit=Number(digits[i])
 runs.push(1+digit%3,1,1+(digit+i)%4,2,1+(i+1)%2,1+(i+digit)%2)
}
runs.push(2,1,1)
let x=0
const step=pencil.width/runs.reduce((a,b)=>a+b,0)
const bars=[]
runs.forEach((v,i)=>{
 if(i%2===0)bars.push({type:"rectangle",name:"Ink",x,y:0,width:v*step,height:pencil.height,fill:pencil.input.ink})
 x+=v*step
})
return bars;
