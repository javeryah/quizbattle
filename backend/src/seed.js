// Sample quizzes inserted on first start (only if the quizzes table is empty).
module.exports = [
  {
    title: 'DevOps Basics',
    description: 'Git, Docker, Kubernetes, CI/CD — test what you learned this semester!',
    questions: [
      { text: 'Which tool is used for container orchestration?', options: ['Docker', 'Kubernetes', 'Ansible', 'Git'], correctIndex: 1 },
      { text: 'Terraform is mainly used for…', options: ['Configuration management', 'Infrastructure as Code', 'Monitoring', 'UI testing'], correctIndex: 1 },
      { text: 'Which tool scrapes and stores metrics as time series?', options: ['Grafana', 'Prometheus', 'Jenkins', 'Selenium'], correctIndex: 1 },
      { text: 'What does CI stand for?', options: ['Continuous Integration', 'Code Inspection', 'Container Instance', 'Cloud Infrastructure'], correctIndex: 0 },
      { text: 'Which command creates a new Git branch and switches to it?', options: ['git branch -d dev', 'git checkout -b dev', 'git merge dev', 'git push -b dev'], correctIndex: 1 },
      { text: 'Trivy is used to…', options: ['Scan images for vulnerabilities', 'Load-test APIs', 'Schedule pods', 'Write Dockerfiles'], correctIndex: 0 },
      { text: 'In Kubernetes, the smallest deployable unit is a…', options: ['Node', 'Pod', 'Service', 'Namespace'], correctIndex: 1 },
      { text: 'Ansible connects to Linux servers mainly over…', options: ['SSH', 'FTP', 'SMTP', 'Telnet'], correctIndex: 0 },
    ],
  },
  {
    title: 'Pakistan General Knowledge',
    description: 'How well do you know Pakistan?',
    questions: [
      { text: 'What is the capital of Pakistan?', options: ['Karachi', 'Lahore', 'Islamabad', 'Peshawar'], correctIndex: 2 },
      { text: 'Which is the highest mountain in Pakistan?', options: ['Nanga Parbat', 'K2', 'Tirich Mir', 'Rakaposhi'], correctIndex: 1 },
      { text: 'What is the national language of Pakistan?', options: ['Punjabi', 'English', 'Urdu', 'Sindhi'], correctIndex: 2 },
      { text: 'Which is the longest river in Pakistan?', options: ['Jhelum', 'Chenab', 'Ravi', 'Indus'], correctIndex: 3 },
      { text: 'What is the national flower of Pakistan?', options: ['Rose', 'Jasmine', 'Tulip', 'Sunflower'], correctIndex: 1 },
      { text: 'Which city is called the "City of Lights"?', options: ['Karachi', 'Lahore', 'Multan', 'Quetta'], correctIndex: 0 },
      { text: 'In which year did Pakistan gain independence?', options: ['1945', '1947', '1956', '1971'], correctIndex: 1 },
      { text: 'Faisal Mosque is located in…', options: ['Lahore', 'Karachi', 'Islamabad', 'Faisalabad'], correctIndex: 2 },
    ],
  },
  {
    title: 'Cricket Trivia',
    description: 'For the cricket fans in the class 🏏',
    questions: [
      { text: 'In which year did Pakistan win the Cricket World Cup?', options: ['1987', '1992', '1999', '2011'], correctIndex: 1 },
      { text: 'Who captained Pakistan in the 1992 World Cup?', options: ['Wasim Akram', 'Javed Miandad', 'Imran Khan', 'Inzamam-ul-Haq'], correctIndex: 2 },
      { text: 'Pakistan won the ICC Champions Trophy in…', options: ['2009', '2013', '2017', '2021'], correctIndex: 2 },
      { text: 'Pakistan won the T20 World Cup in…', options: ['2007', '2009', '2012', '2016'], correctIndex: 1 },
      { text: 'How many legal balls are there in an over?', options: ['4', '5', '6', '8'], correctIndex: 2 },
      { text: 'Who is known as the "Rawalpindi Express"?', options: ['Shoaib Akhtar', 'Waqar Younis', 'Shaheen Afridi', 'Mohammad Amir'], correctIndex: 0 },
      { text: 'Who has taken the most wickets in ODI cricket?', options: ['Wasim Akram', 'Muttiah Muralitharan', 'Waqar Younis', 'Shane Warne'], correctIndex: 1 },
      { text: 'What does PSL stand for?', options: ['Pakistan Star League', 'Premier Sports League', 'Pakistan Super League', 'Punjab Super League'], correctIndex: 2 },
    ],
  },
  {
    title: 'Tech & Programming',
    description: 'Quick-fire computer science questions',
    questions: [
      { text: 'What does HTML stand for?', options: ['HyperText Markup Language', 'High Transfer Machine Language', 'HyperTool Multi Language', 'Home Text Markup Language'], correctIndex: 0 },
      { text: 'Which language runs natively in web browsers?', options: ['Python', 'Java', 'JavaScript', 'C++'], correctIndex: 2 },
      { text: 'HTTP status code 404 means…', options: ['Server error', 'Not Found', 'Unauthorized', 'OK'], correctIndex: 1 },
      { text: 'Which of these is a NoSQL database?', options: ['PostgreSQL', 'MySQL', 'MongoDB', 'SQLite'], correctIndex: 2 },
      { text: 'What is the default port of PostgreSQL?', options: ['3306', '5432', '27017', '6379'], correctIndex: 1 },
      { text: 'Who created Linux?', options: ['Bill Gates', 'Linus Torvalds', 'Dennis Ritchie', 'Steve Jobs'], correctIndex: 1 },
      { text: 'Which data structure follows LIFO?', options: ['Queue', 'Stack', 'Tree', 'Graph'], correctIndex: 1 },
      { text: 'How many bits are in one byte?', options: ['4', '8', '16', '32'], correctIndex: 1 },
    ],
  },
];
