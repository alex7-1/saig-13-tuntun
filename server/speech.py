import io, json, wave, os, re, numpy as np
from http.server import HTTPServer,BaseHTTPRequestHandler
from faster_whisper import WhisperModel
model=WhisperModel(os.environ['SAIG13_MODEL'], device='cpu',compute_type='int8',cpu_threads=2,num_workers=1,local_files_only=True)
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def reply(self,code,body):
        data=json.dumps(body,ensure_ascii=False).encode('utf-8')
        self.send_response(code);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
    def do_GET(self):self.reply(200 if self.path=='/health' else 404,{'ok':True})
    def do_POST(self):
        try:
            n=int(self.headers.get('Content-Length','0'))
            if self.path!='/speech' or n<1000 or n>850000:raise ValueError()
            with wave.open(io.BytesIO(self.rfile.read(n)),'rb') as f:
                if f.getnchannels()!=1 or f.getsampwidth()!=2 or f.getframerate()!=16000 or f.getnframes()>410000:raise ValueError()
                samples=np.frombuffer(f.readframes(410000),dtype='<i2').astype('float32')/32768
            if not len(samples) or np.abs(samples).max()<0.004:raise ValueError()
            segments,_=model.transcribe(samples,language='zh',beam_size=3,vad_filter=True,vad_parameters={'min_silence_duration_ms':500},condition_on_previous_text=False,temperature=0,initial_prompt='中文简体。校园互助，代取快递。门卫、快递站、快递柜。')
            text=''.join(s.text for s in segments if s.no_speech_prob<0.8).strip()
            if not text or len(text)>180 or re.search('字幕|订阅|点赞|中文简体|未经授权',text):raise ValueError()
            self.reply(200,{'text':text})
        except Exception:self.reply(400,{'error':True})
HTTPServer(('127.0.0.1',8834),Handler).serve_forever()
