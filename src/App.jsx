
import { useState, useEffect, Component } from 'react'
import { Document, Page, pdfjs } from 'react-pdf'
import 'react-pdf/dist/Page/AnnotationLayer.css'
import 'react-pdf/dist/Page/TextLayer.css'
import questionsData from './data/questions.json'
import './App.css'

// Use CDN for worker to avoid build/path issues on mobile/different environments
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error("PDF Render Error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function App() {
  const [answers, setAnswers] = useState({})
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [timer, setTimer] = useState(0)
  const [isRunning, setIsRunning] = useState(true)

  const [showReview, setShowReview] = useState(false)

  useEffect(() => {
    let interval = null
    if (isRunning) {
      interval = setInterval(() => {
        setTimer((t) => t + 1)
      }, 1000)
    }
    return () => clearInterval(interval)
  }, [isRunning])

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }

  const handleInputChange = (id, value) => {
    if (isSubmitted) return
    setAnswers(prev => ({ ...prev, [id]: value }))
  }

  const handleSubmit = () => {
    if (window.confirm('确定要交卷吗？')) {
        setIsSubmitted(true)
        setIsRunning(false)
        window.scrollTo(0, 0)
    }
  }

  const calculateScore = () => {
    let totalQuestions = 0;
    let correctCount = 0;

    questionsData.forEach(section => {
        section.questions.forEach(q => {
            if (q.type === 'mcq' || q.type === 'multi-select') {
                totalQuestions++;
                const userAnswer = answers[q.id];
                
                if (q.type === 'mcq') {
                    if (userAnswer === q.answer) correctCount++;
                } else if (q.type === 'multi-select') {
                    if (Array.isArray(userAnswer) && 
                        userAnswer.length === q.answer.length && 
                        userAnswer.every(val => q.answer.includes(val))) {
                        correctCount++;
                    }
                }
            }
        });
    });

    return {
        total: totalQuestions,
        correct: correctCount,
        wrong: totalQuestions - correctCount
    };
  };

  useEffect(() => {
    if (showReview) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'auto';
    }
    return () => { document.body.style.overflow = 'auto'; }
  }, [showReview]);

  const [numPages, setNumPages] = useState(null);

  function onDocumentLoadSuccess({ numPages }) {
    setNumPages(numPages);
  }

  const score = isSubmitted ? calculateScore() : null;

  return (
    <>
      {showReview && (
          <div className="review-overlay" style={{
              position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, 
              background: '#fff', zIndex: 1000, display: 'flex', flexDirection: 'column'
          }}>
              <div style={{
                  padding: '10px 20px', background: '#f5f5f5', borderBottom: '1px solid #ddd',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  flexShrink: 0
              }}>
                  <h2>复习资料</h2>
                  <button onClick={() => setShowReview(false)} style={{
                      padding: '8px 16px', background: '#2196f3', color: '#fff', 
                      border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '1em'
                  }}>
                      返回测试
                  </button>
              </div>
              
              <div style={{flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center', background: '#525659', padding: '20px'}}>
                    
                    <div style={{marginBottom: '15px', textAlign: 'center', color: '#fff'}}>
                        <p style={{fontSize: '0.9em', margin: '5px 0'}}>如果下方无法显示内容，请：</p>
                        <a href="/review.pdf" target="_blank" rel="noopener noreferrer" style={{
                            display: 'inline-block', padding: '6px 12px', background: '#fff', 
                            color: '#333', borderRadius: '4px', textDecoration: 'none', fontWeight: 'bold'
                        }}>
                            👉 点击此处直接打开 PDF
                        </a>
                    </div>

                    <ErrorBoundary fallback={
                        <div style={{color: 'white', textAlign: 'center', padding: '20px'}}>
                            <p>预览组件加载出错。</p>
                            <p>请点击上方按钮直接查看 PDF。</p>
                        </div>
                    }>
                        <Document
                            file="/review.pdf"
                            onLoadSuccess={onDocumentLoadSuccess}
                            loading={<div style={{color: 'white', marginTop: '20px'}}>正在加载 PDF...</div>}
                            error={
                                <div style={{color: '#ff6b6b', marginTop: '20px', textAlign: 'center'}}>
                                    <p>加载 PDF 文件失败。</p>
                                    <p>请检查网络或尝试点击上方链接。</p>
                                </div>
                            }
                        >
                            {numPages && Array.from(new Array(numPages), (el, index) => (
                                <Page 
                                    key={`page_${index + 1}`}
                                    pageNumber={index + 1} 
                                    renderTextLayer={false} 
                                    renderAnnotationLayer={false}
                                    width={Math.min(window.innerWidth - 40, 800)}
                                    className="pdf-page"
                                    error={<div style={{color: '#ffcdca'}}>页面渲染出错</div>}
                                />
                            ))}
                        </Document>
                    </ErrorBoundary>
                </div>
          </div>
      )}

      <div className="container">
       <header className="header">
          <div className="timer">⏱️ {formatTime(timer)}</div>
          <h1 className="app-title">三年级复习</h1>
          <button onClick={() => setShowReview(true)} className="pdf-link review-btn">📄 复习资料</button>
       </header>

       {isSubmitted && score && (
            <div style={{
                padding: '20px', 
                background: '#e3f2fd', 
                borderRadius: '15px', 
                marginBottom: '30px',
                border: '2px solid #2196f3',
                textAlign: 'center'
            }}>
                <h2 style={{color: '#1565c0', marginTop: 0}}>复习结果</h2>
                <div style={{display: 'flex', justifyContent: 'space-around', flexWrap: 'wrap', gap: '10px'}}>
                    <div style={{padding: '10px', background: 'white', borderRadius: '10px', minWidth: '100px'}}>
                        <div style={{fontSize: '0.9em', color: '#666'}}>总用时</div>
                        <div style={{fontSize: '1.2em', fontWeight: 'bold'}}>{formatTime(timer)}</div>
                    </div>
                    <div style={{padding: '10px', background: 'white', borderRadius: '10px', minWidth: '100px'}}>
                        <div style={{fontSize: '0.9em', color: '#666'}}>总题目</div>
                        <div style={{fontSize: '1.2em', fontWeight: 'bold'}}>{score.total}</div>
                    </div>
                    <div style={{padding: '10px', background: 'white', borderRadius: '10px', minWidth: '100px'}}>
                        <div style={{fontSize: '0.9em', color: '#666'}}>正确</div>
                        <div style={{fontSize: '1.2em', fontWeight: 'bold', color: '#4caf50'}}>{score.correct}</div>
                    </div>
                    <div style={{padding: '10px', background: 'white', borderRadius: '10px', minWidth: '100px'}}>
                        <div style={{fontSize: '0.9em', color: '#666'}}>错误</div>
                        <div style={{fontSize: '1.2em', fontWeight: 'bold', color: '#f44336'}}>{score.wrong}</div>
                    </div>
                </div>
            </div>
       )}

       {questionsData.map((section, sIndex) => (
         <div key={sIndex} className="section">
           <h2 className="section-title">{section.title}</h2>
           {section.questions.map((q) => {
             // Handle Image Type (Visual Review)
             if (q.type === 'image') {
                 return (
                     <div key={q.id} className="question-item image-item" style={{textAlign: 'center', margin: '20px 0'}}>
                        <img src={q.imageUrl} alt={q.text} style={{maxWidth: '100%', borderRadius: '10px', border: '2px solid #eee'}} />
                        <p style={{fontSize: '0.9em', color: '#666'}}>{q.text}</p>
                     </div>
                 )
             }
             
             // Handle Pure Text
             if (q.type === 'text') {
                 return (
                     <div key={q.id} className="question-item" style={{whiteSpace: 'pre-wrap'}}>
                        {q.displayId ? <strong>{q.displayId}. </strong> : null}
                        {q.content}
                     </div>
                 )
             }

             // Handle MCQ
             if (q.type === 'mcq') {
                 const userAnswer = answers[q.id] || '';
                 const isCorrect = userAnswer === q.answer;
                 
                 return (
                     <div key={q.id} className="question-item mcq-item" style={{background: '#fff', padding: '15px', borderRadius: '10px', marginBottom: '20px', border: '1px solid #eee'}}>
                         <div style={{marginBottom: '10px', fontWeight: 'bold'}}>
                            {q.displayId ? `${q.displayId}. ` : ''}{q.question.replace('______', ' ______ ')}
                         </div>
                         <div className="options-grid" style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px'}}>
                             {q.options.map((opt, optIndex) => {
                                 const isSelected = userAnswer === opt;
                                 let btnStyle = {
                                     padding: '8px 12px',
                                     border: '2px solid #ddd',
                                     borderRadius: '8px',
                                     background: '#f9f9f9',
                                     cursor: 'pointer',
                                     textAlign: 'left',
                                     fontSize: '0.95em',
                                     transition: 'all 0.2s',
                                     color: '#333'
                                 };

                                 if (isSelected) {
                                     btnStyle.background = '#e3f2fd';
                                     btnStyle.borderColor = '#2196f3';
                                 }

                                 if (isSubmitted) {
                                     if (opt === q.answer) {
                                         btnStyle.background = '#c8e6c9'; // Green for correct
                                         btnStyle.borderColor = '#4caf50';
                                         btnStyle.fontWeight = 'bold';
                                     } else if (isSelected && opt !== q.answer) {
                                         btnStyle.background = '#ffcdd2'; // Red for wrong
                                         btnStyle.borderColor = '#f44336';
                                     }
                                 }

                                 return (
                                     <button 
                                        key={optIndex}
                                        onClick={() => handleInputChange(q.id, opt)}
                                        disabled={isSubmitted}
                                        style={btnStyle}
                                     >
                                         {String.fromCharCode(65 + optIndex)}. {opt}
                                     </button>
                                 )
                             })}
                         </div>
                         {isSubmitted && !isCorrect && (
                             <div style={{marginTop: '10px', color: '#f57f17', fontSize: '0.9em'}}>
                                 正确答案: {q.answer}
                             </div>
                         )}
                     </div>
                 )
             }
             
             // Handle Multi-Select
             if (q.type === 'multi-select') {
                 // For multi-select, answer is an array. User answer should also be array.
                 const userAnswer = answers[q.id] || []; // Array of strings
                 
                 // Check correctness: exact match of arrays (sort-independent logic needed)
                 const isCorrect = Array.isArray(userAnswer) && 
                                   userAnswer.length === q.answer.length && 
                                   userAnswer.every(val => q.answer.includes(val));

                 return (
                     <div key={q.id} className="question-item multi-select-item" style={{background: '#fff', padding: '15px', borderRadius: '10px', marginBottom: '20px', border: '1px solid #eee'}}>
                         <div style={{marginBottom: '10px', fontWeight: 'bold'}}>
                            {q.displayId ? `${q.displayId}. ` : ''}{q.question} <span style={{fontSize:'0.8em', color: '#888'}}>(多选)</span>
                         </div>
                         <div className="options-grid" style={{display: 'grid', gridTemplateColumns: '1fr', gap: '10px'}}>
                             {q.options.map((opt, optIndex) => {
                                 const isSelected = userAnswer.includes(opt);
                                 let btnStyle = {
                                     padding: '8px 12px',
                                     border: '2px solid #ddd',
                                     borderRadius: '8px',
                                     background: '#f9f9f9',
                                     cursor: 'pointer',
                                     textAlign: 'left',
                                     fontSize: '0.95em',
                                     transition: 'all 0.2s',
                                     color: '#333',
                                     display: 'flex',
                                     alignItems: 'center'
                                 };

                                 if (isSelected) {
                                     btnStyle.background = '#e3f2fd';
                                     btnStyle.borderColor = '#2196f3';
                                 }

                                 if (isSubmitted) {
                                     if (q.answer.includes(opt)) {
                                         btnStyle.background = '#c8e6c9'; // Correct option
                                         btnStyle.borderColor = '#4caf50';
                                         btnStyle.fontWeight = 'bold';
                                     } else if (isSelected) {
                                         btnStyle.background = '#ffcdd2'; // Wrongly selected
                                         btnStyle.borderColor = '#f44336';
                                     }
                                 }

                                 return (
                                     <div 
                                        key={optIndex}
                                        onClick={() => {
                                            if (isSubmitted) return;
                                            const newAns = isSelected 
                                                ? userAnswer.filter(a => a !== opt)
                                                : [...userAnswer, opt];
                                            handleInputChange(q.id, newAns);
                                        }}
                                        style={btnStyle}
                                     >
                                         <input 
                                            type="checkbox" 
                                            checked={isSelected} 
                                            readOnly 
                                            style={{marginRight: '10px', width: 'auto'}}
                                         />
                                         {opt}
                                     </div>
                                 )
                             })}
                         </div>
                         {isSubmitted && !isCorrect && (
                             <div style={{marginTop: '10px', color: '#f57f17', fontSize: '0.9em'}}>
                                 正确答案: 
                                 <ul style={{margin: '5px 0 0 20px', padding: 0}}>
                                     {q.answer.map((a, i) => <li key={i}>{a}</li>)}
                                 </ul>
                             </div>
                         )}
                     </div>
                 )
             }
             
             return null;
           })}
         </div>
       ))}

       <div className="controls">
         {!isSubmitted && (
           <button className="submit-btn" onClick={handleSubmit}>交卷</button>
         )}
         {isSubmitted && (
            <div style={{fontSize: '1.2em', fontWeight: 'bold', color: '#f57f17'}}>
                考试结束！用时: {formatTime(timer)}
            </div>
         )}
       </div>
    </div>
    </>
  )
}

export default App
