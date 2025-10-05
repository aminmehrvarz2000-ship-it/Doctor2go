import { WebhookClient, Suggestion } from 'dialogflow-fulfillment';

export default function handler(req, res) {
  if (req.method === 'GET') {
    res.status(200).send('OK');
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).send('Method Not Allowed');
    return;
  }

  const agent = new WebhookClient({ request: req, response: res });

  const yn = (v) => {
    if (!v) return false;
    const s = ('' + v).trim();
    return ['بله','بلی','اره','آره','yes','y','yep','true','1'].includes(s);
  };
  const anyIncludes = (arr, keys) => {
    if (!arr) return false;
    const text = Array.isArray(arr) ? arr.join(' ').toLowerCase() : (''+arr).toLowerCase();
    return keys.some(k => text.includes(k));
  };
  const top3Differential = ({location, assoc, pattern, severity, age, sex, preg}) => {
    const dx = [];
    const A = (s)=>assoc && anyIncludes(assoc, s.map(x=>x.toLowerCase()));
    switch(location){
      case 'Epigastrium':
        if (A(['پشت','کمر']) || A(['به پشت','به کمر'])) dx.push('پانکراتیت');
        dx.push('زخم معده/دوازدهه');
        dx.push('ریفلاکس/گاستریت');
        if (+age>=50 && (A(['تنگی نفس','عرق سرد'])||A(['قفسه سینه']))) dx.push('ایسکمی قلبی تحتانی');
        break;
      case 'RUQ':
        dx.push('کولیک صفراوی/کوله‌سیستیت');
        if (A(['زردی','یرقان'])) dx.push('انسداد صفراوی/کولانژیت');
        dx.push('هپاتیت');
        break;
      case 'LUQ':
        dx.push('گاستریت/مشکلات طحال');
        dx.push('پانکراتیت');
        dx.push('پنومونی لوب تحتانی چپ (ارجاعی)');
        break;
      case 'RLQ':
        dx.push('آپاندیسیت');
        if (sex==='زن') dx.push('کیست/پیچ‌خوردگی تخمدان یا PID');
        dx.push('سنگ حالب راست');
        break;
      case 'LLQ':
        dx.push('دیورتیکولیت');
        dx.push('کولیت');
        dx.push('سنگ حالب چپ');
        break;
      case 'Periumbilical':
        dx.push('گاستروانتریت/مسمومیت غذایی');
        if (A(['عدم دفع','نفخ شدید'])) dx.push('انسداد روده');
        dx.push('IBS/یبوست');
        break;
      case 'Diffuse':
        dx.push('گاستروانتریت/IBS');
        if (A(['عدم دفع','نفخ شدید'])) dx.push('انسداد روده');
        dx.push('ایسکمی مزانتریک (در پرریسک)');
        break;
      default:
        dx.push('بررسی بیشتر لازم است');
    }
    if (+severity >= 7 && !dx.includes('ارجاع سریع لازم')) dx.unshift('ارجاع سریع لازم (شدت بالا)');
    return [...new Set(dx)].slice(0,3);
  };
  const disposition = (params) => {
    const rf = [
      yn(params.sudden_severe),
      yn(params.boardlike),
      yn(params.syncope),
      yn(params.jaundice),
      yn(params.obstipation),
      yn(params.trauma),
      yn(params.pregnant_any),
      yn(params.uni_bleeding),
    ];
    const anyRed = rf.some(Boolean);
    const severity = Number(params.severity||0);
    const age = Number(params.age||0);
    const highRisk = yn(params.high_risk) || age>=65;
    const assoc = params.assoc || [];
    const hasFever = anyIncludes(assoc, ['تب','لرز']);
    const dehydration = anyIncludes(assoc, ['خشکی دهان','کم‌آبی','نتونم مایعات نگه دارم']);
    if (anyRed) return 'ER';
    if (anyIncludes(assoc, ['عدم دفع','نفخ شدید'])) return 'ER';
    if (anyIncludes(assoc, ['زردی'])) return 'URGENT';
    if (severity >= 8) return 'URGENT';
    if (severity >= 7 && (hasFever || highRisk || dehydration)) return 'URGENT';
    if (highRisk && (hasFever || severity>=6)) return 'URGENT';
    return 'HOME';
  };
  const safetyNet = () => 'اگر تب بالا، استفراغ مکرر، بی‌حالی، بدتر شدن درد، عدم دفع گاز/مدفوع، زردی یا خون‌ریزی دیدی → فوراً مراجعه کن.';
  const homeAdvice = (location) => {
    const base = [
      'مایعات شفاف و غذاهای سبک، وعده‌های کوچک.',
      'فعلاً از غذاهای چرب/ادویه‌دار و الکل پرهیز کن.',
      'برای درد، استامینوفن معمولاً امن‌تر از NSAID است؛ اگر سابقه زخم/مشکل کلیه یا کم‌آبی داری، از NSAID خودداری کن.'
    ];
    if (location==='RUQ') base.push('اگر بعد غذای چرب بدتر می‌شود، احتمال مشکل صفراوی هست.');
    if (location==='Periumbilical' || location==='Diffuse') base.push('در اسهال/تهوع، هیدراته بمان و از لبنیات پرچرب فعلاً پرهیز کن.');
    return base.join('\n• ');
  };

  const collectFlagsHandler = (agent) => {
    const p = agent.parameters || {};
    const disp = disposition(p);
    if (disp === 'ER'){
      agent.add('با توجه به علائمی که گفتی، این وضعیت می‌تواند خطرناک باشد. لطفاً همین الان به اورژانس مراجعه کن.');
      agent.add('نکات سریع: چیزی نخور/ننوش اگر تهوع شدیده، NSAID مصرف نکن، اگر امکانش هست با همراه برو.');
      return;
    }
    agent.add('مرسی. حالا چند سؤال کوتاه برای اولویت‌بندی:');
    agent.add('شدت درد از ۰ تا ۱۰؟');
    agent.setContext({ name:'triage_basic', lifespan:5, parameters: p });
  };
  const triageBasicHandler = (agent) => {
    const p = { ...(agent.getContext('triage_basic')?.parameters||{}), ...agent.parameters };
    agent.setContext({ name:'triage_basic', lifespan:5, parameters: p });
    agent.add('کجای شکم بیشتر درد می‌کند؟ (بالا راست/بالا وسط/بالا چپ/پایین راست/پایین چپ/دور ناف/منتشر)');
    agent.setContext({ name:'triage_location', lifespan:5, parameters: p });
  };
  const triageLocationHandler = (agent) => {
    const p = { ...(agent.getContext('triage_location')?.parameters||{}), ...agent.parameters };
    agent.setContext({ name:'triage_location', lifespan:5, parameters: p });
    agent.add('علائم همراه داری؟ (تهوع/استفراغ/اسهال/یبوست/تب/نفخ/زردی/خون در مدفوع/سوزش ادرار/ادرار خونی)');
    agent.setContext({ name:'triage_associated', lifespan:5, parameters: p });
  };
  const triageAssociatedHandler = (agent) => {
    const p = { ...(agent.getContext('triage_associated')?.parameters||{}), ...agent.parameters };
    agent.setContext({ name:'triage_associated', lifespan:5, parameters: p });
    agent.add('سن؟');
    agent.add(new Suggestion('25'));
    agent.add(new Suggestion('40'));
    agent.add('جنسیت؟ (زن/مرد)');
    agent.setContext({ name:'triage_special_groups', lifespan:5, parameters: p });
  };
  const triageSpecialGroupsHandler = (agent) => {
    const p = { ...(agent.getContext('triage_special_groups')?.parameters||{}), ...agent.parameters };
    const disp = disposition(p);
    const age = Number(p.age||0);
    const sex = p.sex || 'نامشخص';
    const location = p.location || 'نامشخص';
    const dx = top3Differential({
      location,
      assoc: p.assoc,
      pattern: p.pattern,
      severity: Number(p.severity||0),
      age,
      sex,
      preg: p.preg
    });
    if (disp === 'ER'){
      agent.add('با توجه به اطلاعاتت، احتمال وضعیت اورژانسی وجود دارد. لطفاً همین الان به اورژانس مراجعه کن.');
      agent.add('نکات: از NSAID پرهیز کن؛ اگر ممکن است با همراه برو.');
      agent.add(safetyNet());
      return;
    }
    if (disp === 'URGENT'){
      agent.add(`خلاصه ارزیابی:\n- محل درد: ${location}\n- شدت: ${p.severity}\n- سن/جنس: ${age} / ${sex}\n- محتمل‌ترین‌ها: ${dx.join('، ')}`);
      agent.add('توصیه: بهتر است امروز (≤۲۴ ساعت) ویزیت حضوری شوی تا معاینه و در صورت نیاز آزمایش/تصویربرداری انجام شود.');
      agent.add(safetyNet());
      return;
    }
    agent.add(`محتمل‌ترین‌ها: ${dx.join('، ')}`);
    agent.add('در حال حاضر می‌توانی مراقبت خانگی انجام دهی و ظرف ۴۸–۷۲ ساعت پیگیری کنی، مگر اینکه بدتر شود.');
    agent.add('پیشنهادها:\n• ' + homeAdvice(location));
    agent.add(safetyNet());
  };

  const intentMap = new Map();
  intentMap.set('RedFlags_Stepper', collectFlagsHandler);
  intentMap.set('Triage_Basic', triageBasicHandler);
  intentMap.set('Triage_Location', triageLocationHandler);
  intentMap.set('Triage_Associated', triageAssociatedHandler);
  intentMap.set('Triage_SpecialGroups', triageSpecialGroupsHandler);

  agent.handleRequest(intentMap);
}