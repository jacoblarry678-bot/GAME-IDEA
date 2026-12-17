#!/bin/bash
# assemble frames + soundtrack into the final video with anime impact frames, titles and letterbox
IN=${1:-/tmp/frames}; OUT=${2:-/tmp/work/choso_vs_sukuna.mp4}; START=${3:-1}
FB=/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf
F2=/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf
T=24
VF="negate=enable='between(n,443,444)',hue=s=0:enable='between(n,443,445)',\
eq=brightness=0.35:enable='eq(n,112)+eq(n,208)+eq(n,362)+eq(n,445)+eq(n,456)',\
eq=gamma=1.12:saturation=1.12,vignette=PI/5,\
drawbox=x=0:y=0:w=iw:h=56:color=black:t=fill,drawbox=x=0:y=ih-56:w=iw:h=56:color=black:t=fill,\
fade=t=in:st=0:d=0.6,\
drawtext=fontfile=$FB:text='CHOSO':fontsize=86:fontcolor=0xE0242E:x=90:y=h*0.62:alpha='if(lt(t,0.4),0,if(lt(t,0.8),(t-0.4)/0.4,if(lt(t,2.4),1,max(0,(2.8-t)/0.4))))':enable='between(t,0.4,2.8)',\
drawtext=fontfile=$F2:text='Death Painting Womb':fontsize=24:fontcolor=white:x=94:y=h*0.62+92:alpha='if(lt(t,0.6),0,if(lt(t,1.0),(t-0.6)/0.4,if(lt(t,2.4),1,max(0,(2.8-t)/0.4))))':enable='between(t,0.6,2.8)',\
drawtext=fontfile=$FB:text='SUKUNA':fontsize=86:fontcolor=0xF4D8D8:x=w-tw-90:y=h*0.62:alpha='if(lt(t,0.9),0,if(lt(t,1.3),(t-0.9)/0.4,if(lt(t,2.6),1,max(0,(2.9-t)/0.3))))':enable='between(t,0.9,2.9)',\
drawtext=fontfile=$F2:text='King of Curses':fontsize=24:fontcolor=white:x=w-tw-94:y=h*0.62+92:alpha='if(lt(t,1.1),0,if(lt(t,1.5),(t-1.1)/0.4,if(lt(t,2.6),1,max(0,(2.9-t)/0.3))))':enable='between(t,1.1,2.9)',\
drawtext=fontfile=$FB:text='VS':fontsize=64:fontcolor=white:x=(w-tw)/2:y=h*0.64:alpha='if(lt(t,1.4),0,if(lt(t,1.6),(t-1.4)/0.2,if(lt(t,2.6),1,max(0,(2.9-t)/0.3))))':enable='between(t,1.4,2.9)',\
drawtext=fontfile=$F2:text='Convergence':fontsize=30:fontcolor=white@0.85:x=70:y=h-110:enable='between(t,3.0,4.4)',\
drawtext=fontfile=$F2:text='Piercing Blood':fontsize=30:fontcolor=white@0.85:x=70:y=h-110:enable='between(t,4.6,5.6)',\
drawtext=fontfile=$F2:text='Supernova':fontsize=30:fontcolor=white@0.85:x=70:y=h-110:enable='between(t,10.6,12.4)',\
drawtext=fontfile=$F2:text='Dismantle':fontsize=30:fontcolor=white@0.85:x=w-tw-70:y=h-110:enable='between(t,14.0,15.6)',\
fade=t=out:st=24.4:d=1.3,\
drawtext=fontfile=$FB:text='CHOSO  VS  SUKUNA':fontsize=64:fontcolor=white:x=(w-tw)/2:y=(h-th)/2:alpha='min(1,max(0,(t-24.6)/0.6))':enable='gte(t,24.6)'"
ffmpeg -y -loglevel error -framerate $T -start_number $START -i $IN/%04d.png -i /tmp/work/sfx.wav \
  -vf "$VF" -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest -movflags +faststart "$OUT"
echo done $OUT
