(() => {
  const encoder=new TextEncoder();
  const xml=value=>String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));
  const declaration='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const crcTable=Array.from({length:256},(_,value)=>{
    for(let i=0;i<8;i++) value=(value&1)?0xedb88320^(value>>>1):value>>>1;
    return value>>>0;
  });
  function zip(files) {
    const chunks=[],directory=[];let offset=0;
    const header=size=>{const bytes=new Uint8Array(size);return {bytes,view:new DataView(bytes.buffer)};};
    for(const [path,content] of files) {
      const name=encoder.encode(path),data=typeof content==='string'?encoder.encode(content):content;
      let crc=0xffffffff;for(const byte of data) crc=crcTable[(crc^byte)&255]^(crc>>>8);crc=(crc^0xffffffff)>>>0;
      const local=header(30);local.view.setUint32(0,0x04034b50,true);local.view.setUint16(4,20,true);
      local.view.setUint16(6,0x0800,true);local.view.setUint16(12,0x5b73,true);
      local.view.setUint32(14,crc,true);local.view.setUint32(18,data.length,true);local.view.setUint32(22,data.length,true);local.view.setUint16(26,name.length,true);
      chunks.push(local.bytes,name,data);
      const central=header(46);central.view.setUint32(0,0x02014b50,true);central.view.setUint16(4,20,true);central.view.setUint16(6,20,true);
      central.view.setUint16(8,0x0800,true);central.view.setUint16(14,0x5b73,true);
      central.view.setUint32(16,crc,true);central.view.setUint32(20,data.length,true);central.view.setUint32(24,data.length,true);central.view.setUint16(28,name.length,true);central.view.setUint32(42,offset,true);
      directory.push(central.bytes,name);offset+=30+name.length+data.length;
    }
    const length=directory.reduce((sum,bytes)=>sum+bytes.length,0),end=header(22);
    end.view.setUint32(0,0x06054b50,true);end.view.setUint16(8,files.length,true);end.view.setUint16(10,files.length,true);end.view.setUint32(12,length,true);end.view.setUint32(16,offset,true);
    return new Blob([...chunks,...directory,end.bytes],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
  }
  function paragraph(text,{bold=false,center=false,size=22}={}) {
    return '<w:p><w:pPr><w:spacing w:after="140"/>'+(center?'<w:jc w:val="center"/>':'')+'</w:pPr><w:r><w:rPr>'+
      '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Microsoft YaHei"/><w:sz w:val="'+size+'"/>'+(bold?'<w:b/>':'')+
      '</w:rPr>'+String(text).split('\n').map((line,index)=>(index?'<w:br/>':'')+'<w:t xml:space="preserve">'+xml(line)+'</w:t>').join('')+'</w:r></w:p>';
  }
  async function imageData(src) {
    const image=new Image();image.src=src;
    await image.decode();
    const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
    canvas.getContext('2d').drawImage(image,0,0);
    const data=canvas.toDataURL('image/png').split(',')[1];
    return {bytes:Uint8Array.from(atob(data),char=>char.charCodeAt(0)),width:image.naturalWidth,height:image.naturalHeight};
  }
  window.clubDownloadDocx=async (card,filename)=>{
    const snapshot=card.cloneNode(true);
    snapshot.querySelectorAll('button,form,script,.d-print-none,[data-loan-feedback]').forEach(node=>node.remove());
    window.clubI18n?.translateTree(snapshot,'en',true);
    const files=[],relations=[];let body='',imageIndex=0;
    const blocks=[];
    function collect(node) {
      if(['TABLE','IMG','P','H1','H2','H3','H4'].includes(node.tagName) || (!node.children.length && node.textContent.trim())){blocks.push(node);return;}
      for(const child of node.children)collect(child);
    }
    for(const child of snapshot.querySelector('.card-body').children)collect(child);
    for(const node of blocks) {
      if(node.tagName==='TABLE') {
        const widths=node.rows[0]?.cells.length===3?[2350,2650,4360]:[3600,5760];
        const grid=widths.map(width=>'<w:gridCol w:w="'+width+'"/>').join('');
        body+='<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map(edge=>'<w:'+edge+' w:val="single" w:sz="4" w:color="CBD5E1"/>').join('')+'</w:tblBorders><w:tblCellMar><w:top w:w="100" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>'+grid+'</w:tblGrid>';
        for(const row of node.rows) {
          body+='<w:tr><w:trPr><w:cantSplit/></w:trPr>';
          for(const [index,cell] of Array.from(row.cells).entries()) {
            body+='<w:tc><w:tcPr><w:tcW w:w="'+(cell.colSpan>1?9360:widths[index])+'" w:type="dxa"/>'+(cell.colSpan>1?'<w:gridSpan w:val="'+cell.colSpan+'"/>':'')+(cell.tagName==='TH'?'<w:shd w:fill="F1F5F9"/>':'')+'</w:tcPr>'+paragraph(cell.textContent,{bold:cell.tagName==='TH'})+'</w:tc>';
          }
          body+='</w:tr>';
        }
        body+='</w:tbl>'+paragraph('');
      } else if(node.tagName==='IMG') {
        const image=await imageData(node.src);const id=++imageIndex;
        files.push(['word/media/image'+id+'.png',image.bytes]);
        relations.push('<Relationship Id="rId'+id+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image'+id+'.png"/>');
        const scale=Math.min(1,600/image.width,850/image.height);
        const width=Math.round(image.width*scale*9525),height=Math.round(image.height*scale*9525);
        body+=paragraph('Invoice Attachment '+id,{bold:true})+'<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="'+width+'" cy="'+height+'"/><wp:docPr id="'+id+'" name="Invoice Attachment '+id+'"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="'+id+'" name="invoice.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId'+id+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+width+'" cy="'+height+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
      } else if(node.textContent.trim()) body+=paragraph(node.textContent,{bold:['H1','H2','H3','H4'].includes(node.tagName),center:node.tagName==='H2',size:['H1','H2'].includes(node.tagName)?32:22});
    }
    files.push(['[Content_Types].xml',declaration+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>']);
    files.push(['_rels/.rels',declaration+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>']);
    files.push(['word/_rels/document.xml.rels',declaration+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+relations.join('')+'</Relationships>']);
    files.push(['word/document.xml',declaration+'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>'+body+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>']);
    const url=URL.createObjectURL(zip(files)),link=document.createElement('a');link.href=url;link.download=filename.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_')+'.docx';
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  };
})();
