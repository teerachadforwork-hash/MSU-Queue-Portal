type ImageFormat = 'png' | 'svg'
export interface ImageLegend { label: string; color: string }
const namespace = 'http://www.w3.org/2000/svg'
const fontFamily = 'Mornamchi, Tahoma, sans-serif'

// Standalone SVGs and images rendered on canvas do not inherit the portal stylesheet.
async function chartFont(face: 'Regular' | 'Bold') {
  const response = await fetch('/fonts/Mornamchi-' + face + '.woff2')

  if (!response.ok) throw new Error('โหลดแบบอักษรสำหรับภาพกราฟไม่สำเร็จ')
  const bytes = new Uint8Array(await response.arrayBuffer())
  const encoded = btoa(String.fromCharCode(...bytes))
  const weight = face === 'Bold' ? '600 700' : '400 500'

  return '@font-face{font-family:Mornamchi;font-weight:' + weight + ';src:url(data:font/woff2;base64,' + encoded + ')}'
}

const svgElement = (tag: string, attrs: Record<string, string | number>) => {
  const node = document.createElementNS(namespace, tag)

  for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,String(value))
  
return node
}

export async function saveChartImage(plot: SVGSVGElement, format: ImageFormat, title: string, legend: ImageLegend[], dark: boolean) {
  const bounds = plot.getBoundingClientRect()
  const width = Math.ceil(bounds.width), plotHeight = Math.ceil(bounds.height)

  if (!width || !plotHeight) throw new Error('กราฟยังแสดงไม่สมบูรณ์')
  const background = dark ? '#312d4b' : '#ffffff'
  const ink = dark ? '#f2f1f6' : '#25364b'
  const padding = 18
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')

  if (!context) throw new Error('ไม่สามารถสร้างภาพกราฟได้')
  const doc = svgElement('svg',{width,role:'img','aria-label':title,'font-family':fontFamily})
  const style = svgElement('style',{})

  style.textContent = (await Promise.all([chartFont('Regular'), chartFont('Bold')])).join('\n')
  doc.append(style)
  await document.fonts.ready
  const back = svgElement('rect',{width:'100%',height:'100%',fill:background})

  doc.append(back)
  let y = padding

  function write(text:string, size:number, x:number, bold=false) {
    context!.font = (bold ? 'bold ' : '') + size + 'px ' + fontFamily
    let line = ''

    const push = () => {
      y += size + 7
      const element = svgElement('text',{x,y,fill:ink,'font-size':size,'font-weight':bold?700:400})

      element.textContent = line
      doc.append(element)
    }

    for (const {segment} of new Intl.Segmenter('th',{granularity:'grapheme'}).segment(text)) {
      if (line && context!.measureText(line + segment).width > width - x - padding) {push(); line=''}
      line += segment
    }

    push()
  }

  write(title,18,padding,true)
  const drawing = plot.cloneNode(true) as SVGSVGElement

  drawing.querySelectorAll('foreignObject,.apexcharts-xcrosshairs,.apexcharts-ycrosshairs,.apexcharts-toolbar').forEach(el=>el.remove())
  drawing.setAttribute('y',String(y+10))
  drawing.setAttribute('x','0')
  drawing.setAttribute('width',String(width))
  drawing.setAttribute('height',String(plotHeight))
  doc.append(drawing)
  y += plotHeight + 14

  for (const entry of legend) {
    doc.append(svgElement('circle',{cx:padding+4,cy:y+15,r:4,fill:entry.color}))
    write(entry.label,13,padding+16)
  }

  const height=y+padding

  doc.setAttribute('height',String(height))
  doc.setAttribute('viewBox','0 0 '+width+' '+height)
  const xml = new XMLSerializer().serializeToString(doc)
  const svgBlob = new Blob([xml],{type:'image/svg+xml;charset=utf-8'})
  let output=svgBlob

  if(format==='png') {
    const img=new Image()

    img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(xml)
    await img.decode()
    canvas.width=width*2
    canvas.height=height*2
    context.drawImage(img,0,0,canvas.width,canvas.height)
    output=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('สร้างไฟล์ PNG ไม่สำเร็จ')),'image/png'))
  }

  const url=URL.createObjectURL(output)
  const download=document.createElement('a')

  download.href=url
  download.download=title+'.'+format
  document.body.append(download)
  download.click()
  download.remove()
  window.setTimeout(()=>URL.revokeObjectURL(url),30000)
}
