import type { Topic } from '../contracts/base.ts';
import type { PointKind } from '../contracts/content.ts';
import { defineMessages } from '../i18n/index.ts';

export const kindLabels = defineMessages<Record<PointKind, string>>(
  {
    goal: 'Ne yapılacak',
    context: 'Durum',
    result: 'Beklediğin sonuç',
    form: 'Dil ve biçim',
    limits: 'Sınırlar',
  },
  {
    goal: 'What to do',
    context: 'Situation',
    result: 'Result you want',
    form: 'Tone and form',
    limits: 'Limits',
  },
);

export const topicLabels = defineMessages<Record<Topic, string>>(
  { message: 'Yazışma', learn: 'Öğrenme', plan: 'Planlama', work: 'İş', code: 'Yazılım' },
  { message: 'Writing', learn: 'Learning', plan: 'Planning', work: 'Work', code: 'Software' },
);

export const uiMessages = defineMessages(
  {
    steps: 'Turun adımları',
    stepTask: 'Görev',
    stepMark: 'İşaretle',
    stepCompare: 'Karşılaştır',
    stepDone: 'tamamlandı',
    addSentence: 'Buraya bir cümle ekle',
    inExample: 'Örnekte: ',
    unmarked: 'işaretsiz',
    loading: 'Yükleniyor…',
  },
  {
    steps: 'Steps in this round',
    stepTask: 'Task',
    stepMark: 'Mark',
    stepCompare: 'Compare',
    stepDone: 'done',
    addSentence: 'Add a sentence here',
    inExample: 'In the example: ',
    unmarked: 'not marked',
    loading: 'Loading…',
  },
);
