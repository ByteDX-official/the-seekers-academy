const copy:Record<string,[string,string]>={
  'Academy hours':['اکیڈمی کے اوقات','Academy ke auqaat'],
  'Hour':['گھنٹہ','Ghanta'],
  'Minute':['منٹ','Minute'],
  'AM or PM':['قبل یا بعد دوپہر','AM ya PM'],
  'Application releases':['ایپ کے ورژن','App ke versions'],
  'Web application version':['ویب ایپ ورژن','Web app ka version'],
  'Latest official Android version':['تازہ ترین آفیشل اینڈرائیڈ ورژن','Naya official Android version'],
  'Minimum Android version code':['کم از کم اینڈرائیڈ ورژن کوڈ','Kam az kam Android version code'],
  'Release availability':['ورژن کی دستیابی','Version ki dastiyabi'],
  'Verified APK':['تصدیق شدہ اینڈرائیڈ ایپ','Tasdeeq shuda Android app'],
  'Update policy':['اپ ڈیٹ کا طریقہ','Update ka tareeqa'],
  'Mandatory':['لازمی','Zaroori'],
  'Release date':['جاری ہونے کی تاریخ','Jari honay ki tareekh'],
  'Release notes':['اپ ڈیٹ کی تفصیل','Update ki tafseel'],
  'No Android release is published.':['کوئی اینڈرائیڈ ورژن شائع نہیں ہوا۔','Koi Android version jari nahi hua.'],
  'Android releases are published with the signed package.':['اینڈرائیڈ ورژن دستخط شدہ ایپ کے ساتھ جاری ہوتے ہیں۔','Android version signed app ke saath jari hota hai.'],
  'Release status is unavailable.':['ورژن کی حالت دستیاب نہیں۔','Version ka status abhi dastiyab nahi.'],
  'It will apply after you finish your work.':['آپ کا کام مکمل ہونے کے بعد اپ ڈیٹ ہو گی۔','Aap ka kaam mukammal ho to update lag jayegi.'],
  'Apply when ready':['کام مکمل ہونے پر اپ ڈیٹ کریں','Kaam mukammal ho to update karein'],
}
export const releaseUrdu=Object.fromEntries(Object.entries(copy).map(([key,value])=>[key,value[0]]))
export const releaseRoman=Object.fromEntries(Object.entries(copy).map(([key,value])=>[key,value[1]]))
