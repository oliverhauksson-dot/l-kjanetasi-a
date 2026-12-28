from pathlib import Path
p=Path('../Jurtu-GT3.html')
Path('testview.html').write_text(p.read_text()+'''<script>
onkeydown({code:'KeyC',preventDefault(){}});
onkeydown({code:'KeyW',preventDefault(){}});
for(let i=0;i<560;i++)tick(input());
onkeyup({code:'KeyW'});
displayGame(.01)
</script>''')
