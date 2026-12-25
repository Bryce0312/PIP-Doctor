"""Replay a fictional, opted-in glasses session using the same decision functions as the app."""
import json
from datetime import timedelta
import agent

def replay(scene='quiet',rating=''):
    agent.option(scene,['quiet','noisy','usual'])
    agent.option(rating,['','later','helpful','skip'])
    end=agent.now()
    rows=[]
    def row(day,ms,pause,context):
        data=agent.normalize('signal',dict(context=context,reaction_ms=[ms-15,ms+2,ms,ms-10,ms+31],
                                      speech_ms=10000,pause_ms=pause))
        return dict(kind='signal',device='Rokid simulation',data=data,at=(end-timedelta(days=day)).isoformat(),
                    outcome='',rating='',source='rokid-sim')
    for i in range(1,11):rows.append(row(i,295+(i%4)*10,1200+i*40,'quiet'))
    current=row(0,312 if scene=='usual' else 551,1400 if scene=='usual' else 3800,
                'noisy' if scene=='noisy' else 'quiet')
    report=agent.annotate([current]+rows)[0]
    action=report['comparison']['changed']
    if action:report['rating']=rating
    schedule=agent.plan('signal',[current]+rows)
    return dict(demo=True,measurement=report['title'],comparison=report['comparison'],
                response=report['rating'],delay=schedule['minutes'],before=schedule['base'],
                action='邀你描述当下感受' if action else '不主动追问')
if __name__=='__main__':
    for scenario in ['quiet','noisy','usual']:
        print(json.dumps(replay(scenario,'later'),ensure_ascii=False,indent=2))

