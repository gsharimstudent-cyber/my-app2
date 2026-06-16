import React, { useState, useEffect } from 'react';
import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  signInWithCustomToken, 
  signInAnonymously, 
  onAuthStateChanged 
} from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  doc, 
  setDoc, 
  addDoc, 
  onSnapshot,
  query
} from 'firebase/firestore';

// התחברות ל-Firebase באמצעות הגדרות הסביבה הגלובליות
const firebaseConfig = JSON.parse(__firebase_config);
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'restaurant-rater-app';

// קטגוריות מטבח נפוצות
const CUISINES = [
  "הכל",
  "איטלקי",
  "אסייתי",
  "בשרי / המבורגר",
  "ים תיכוני",
  "בתי קפה וקינוחים",
  "טבעוני / צמחוני",
  "אחר"
];

// אייקון SVG אחיד ומעוצב למסעדות (במקום אימוג'י)
const RestaurantIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-orange-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
  </svg>
);

export default function App() {
  const [user, setUser] = useState(null);
  const [restaurants, setRestaurants] = useState([]);
  const [reviews, setReviews] = useState([]);
  
  // מצבי ממשק (Modals & Filters)
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCuisine, setSelectedCuisine] = useState("הכל");
  const [sortBy, setSortBy] = useState("rating"); // rating, name, reviewsCount
  
  const [showAddRestaurant, setShowAddRestaurant] = useState(false);
  const [showAddReview, setShowAddReview] = useState(null); // יכיל אובייקט מסעדה אם פתוח
  const [selectedRestaurantForReviews, setSelectedRestaurantForReviews] = useState(null); // לצפייה בביקורות
  
  // טפסים
  const [newRestaurant, setNewRestaurant] = useState({
    name: "",
    cuisine: "איטלקי",
    address: "",
    description: ""
  });
  
  const [newReview, setNewReview] = useState({
    reviewerName: "",
    rating: 5,
    dishEaten: "", // מה אכלתי
    liked: true, // אם אהבתי או לא
    comment: ""
  });

  // הודעות מערכת במקום Alert
  const [notification, setNotification] = useState(null);

  const showNotification = (message, type = "success") => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  // 1. תהליך ההתחברות לענן (Auth)
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (error) {
        console.error("Authentication error:", error);
        showNotification("שגיאה בחיבור לענן, אנא נסה לרענן", "error");
      }
    };
    initAuth();

    const unsubscribe = onAuthStateChanged(auth, (usr) => {
      setUser(usr);
    });
    return () => unsubscribe();
  }, []);

  // 2. טעינת נתונים בזמן אמת מהענן (Firestore)
  useEffect(() => {
    if (!user) return;

    // הגדרת נתיבי האוספים לפי החוקים המחמירים של הסביבה (RULE 1)
    const restaurantsColRef = collection(db, 'artifacts', appId, 'public', 'data', 'restaurants');
    const reviewsColRef = collection(db, 'artifacts', appId, 'public', 'data', 'reviews');

    // מאזין למסעדות
    const unsubRestaurants = onSnapshot(restaurantsColRef, (snapshot) => {
      const list = [];
      snapshot.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() });
      });
      setRestaurants(list);
    }, (error) => {
      console.error("Error fetching restaurants:", error);
      showNotification("שגיאה בטעינת מסעדות מהענן", "error");
    });

    // מאזין לביקורות
    const unsubReviews = onSnapshot(reviewsColRef, (snapshot) => {
      const list = [];
      snapshot.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() });
      });
      setReviews(list);
    }, (error) => {
      console.error("Error fetching reviews:", error);
      showNotification("שגיאה בטעינת ביקורות מהענן", "error");
    });

    return () => {
      unsubRestaurants();
      unsubReviews();
    };
  }, [user]);

  // 3. פעולות כתיבה לענן
  const handleAddRestaurant = async (e) => {
    e.preventDefault();
    if (!newRestaurant.name.trim() || !newRestaurant.address.trim()) {
      showNotification("נא למלא שם מסעדה וכתובת", "error");
      return;
    }

    try {
      const restaurantsColRef = collection(db, 'artifacts', appId, 'public', 'data', 'restaurants');
      await addDoc(restaurantsColRef, {
        name: newRestaurant.name,
        cuisine: newRestaurant.cuisine,
        address: newRestaurant.address,
        description: newRestaurant.description,
        createdAt: new Date().toISOString(),
        createdBy: user.uid
      });

      showNotification("המסעדה נוספה בהצלחה לענן! 🎉");
      setNewRestaurant({
        name: "",
        cuisine: "איטלקי",
        address: "",
        description: ""
      });
      setShowAddRestaurant(false);
    } catch (error) {
      console.error("Error adding restaurant:", error);
      showNotification("שגיאה בשמירת המסעדה בענן", "error");
    }
  };

  const handleAddReview = async (e) => {
    e.preventDefault();
    if (!newReview.reviewerName.trim() || !newReview.comment.trim() || !newReview.dishEaten.trim()) {
      showNotification("נא למלא את כל שדות החובה כולל מה אכלת", "error");
      return;
    }

    try {
      const reviewsColRef = collection(db, 'artifacts', appId, 'public', 'data', 'reviews');
      await addDoc(reviewsColRef, {
        restaurantId: showAddReview.id,
        reviewerName: newReview.reviewerName,
        rating: Number(newReview.rating),
        dishEaten: newReview.dishEaten,
        liked: newReview.liked,
        comment: newReview.comment,
        createdAt: new Date().toISOString(),
        userId: user.uid
      });

      showNotification("הדירוג והמנה נשמרו בהצלחה בענן! ⭐");
      setNewReview({
        reviewerName: "",
        rating: 5,
        dishEaten: "",
        liked: true,
        comment: ""
      });
      setShowAddReview(null);
    } catch (error) {
      console.error("Error adding review:", error);
      showNotification("שגיאה בשמירת הדירוג בענן", "error");
    }
  };

  // 4. חישובים ועיבודי נתונים בזיכרון (In-Memory Processing - RULE 2)
  const getRestaurantStats = (restaurantId) => {
    const restaurantReviews = reviews.filter(r => r.restaurantId === restaurantId);
    if (restaurantReviews.length === 0) {
      return { avgRating: 0, count: 0, likesCount: 0 };
    }
    const sum = restaurantReviews.reduce((acc, r) => acc + r.rating, 0);
    const likes = restaurantReviews.filter(r => r.liked).length;
    return {
      avgRating: Number((sum / restaurantReviews.length).toFixed(1)),
      count: restaurantReviews.length,
      likesCount: likes
    };
  };

  // סינון ומיון מסעדות
  const processedRestaurants = restaurants
    .map(restaurant => {
      const { avgRating, count, likesCount } = getRestaurantStats(restaurant.id);
      return { ...restaurant, avgRating, reviewsCount: count, likesCount };
    })
    .filter(r => {
      const matchesSearch = r.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                            r.address.toLowerCase().includes(searchTerm.toLowerCase()) ||
                            r.description.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCuisine = selectedCuisine === "הכל" || r.cuisine === selectedCuisine;
      return matchesSearch && matchesCuisine;
    })
    .sort((a, b) => {
      if (sortBy === "rating") {
        return b.avgRating - a.avgRating || b.reviewsCount - a.reviewsCount;
      }
      if (sortBy === "reviewsCount") {
        return b.reviewsCount - a.reviewsCount;
      }
      if (sortBy === "name") {
        return a.name.localeCompare(b.name, 'he');
      }
      return 0;
    });

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans" dir="rtl">
      
      {/* התראות מערכת צפות */}
      {notification && (
        <div className={`fixed top-4 left-4 right-4 md:left-auto md:w-96 z-50 p-4 rounded-xl shadow-2xl transition-all duration-300 flex items-center gap-3 ${
          notification.type === 'error' ? 'bg-red-500 text-white' : 'bg-emerald-500 text-white'
        }`}>
          <div className="text-2xl">
            {notification.type === 'error' ? '⚠️' : '✅'}
          </div>
          <div className="font-medium">{notification.message}</div>
        </div>
      )}

      {/* Header */}
      <header className="bg-gradient-to-r from-orange-500 to-amber-500 text-white py-8 px-4 shadow-md relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-white opacity-5 rounded-full -mr-10 -mt-10"></div>
        <div className="absolute bottom-0 left-0 w-48 h-48 bg-white opacity-5 rounded-full -ml-20 -mb-20"></div>
        
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4 relative z-10">
          <div>
            <h1 className="text-3xl md:text-4xl font-extrabold flex items-center gap-3 justify-center md:justify-start">
              <span>⭐</span> TasteCloud
            </h1>
            <p className="text-orange-50 mt-1 text-sm md:text-base">שמירת מנות, חוות דעת ודירוגים בענן בזמן אמת</p>
          </div>

          <div className="flex items-center gap-3">
            <button 
              onClick={() => setShowAddRestaurant(true)}
              className="bg-white text-orange-600 hover:bg-orange-50 px-5 py-2.5 rounded-full font-bold shadow-lg transform transition active:scale-95 flex items-center gap-2 text-sm md:text-base"
            >
              <span>➕</span> הוספת מסעדה חדשה
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-6xl mx-auto px-4 py-8">
        
        {/* סרגל חיפוש, סינון ומיון */}
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 mb-8 flex flex-col lg:flex-row gap-4 justify-between items-stretch lg:items-center">
          
          {/* חיפוש חופשי */}
          <div className="relative flex-1">
            <span className="absolute right-4 top-3.5 text-slate-400">🔍</span>
            <input 
              type="text" 
              placeholder="חפש מסעדה לפי שם, כתובת או תיאור..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pr-11 pl-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm transition-all"
            />
          </div>

          {/* סינון קטגוריות */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider ml-1">מטבח:</span>
            <div className="flex flex-wrap gap-1">
              {CUISINES.map((cuisine) => (
                <button
                  key={cuisine}
                  onClick={() => setSelectedCuisine(cuisine)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    selectedCuisine === cuisine 
                      ? 'bg-orange-500 text-white shadow-sm' 
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                  }`}
                >
                  {cuisine}
                </button>
              ))}
            </div>
          </div>

          {/* מיון */}
          <div className="flex items-center gap-2 min-w-[200px]">
            <span className="text-xs font-semibold text-slate-500 ml-1 shrink-0">מיין לפי:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer"
            >
              <option value="rating">דירוג ממוצע (גבוה לנמוך)</option>
              <option value="reviewsCount">כמות דירוגים</option>
              <option value="name">שם א-ת</option>
            </select>
          </div>

        </div>

        {/* סטטוס חיבור לענן */}
        <div className="flex justify-between items-center mb-6 text-xs text-slate-500 px-1">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
            </span>
            <span>מחובר לענן בערוץ חי (מזהה אפליקציה: <span className="font-mono bg-slate-200 px-1 rounded">{appId}</span>)</span>
          </div>
          <div>סה"כ מסעדות שנמצאו: <span className="font-bold text-slate-700">{processedRestaurants.length}</span></div>
        </div>

        {/* רשימת מסעדות */}
        {processedRestaurants.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center border border-slate-100 shadow-sm">
            <div className="text-6xl mb-4">🍽️</div>
            <h3 className="text-xl font-bold text-slate-700 mb-2">לא נמצאו מסעדות</h3>
            <p className="text-slate-400 text-sm max-w-md mx-auto">
              לא מצאנו מסעדה העונה לקריטריוני החיפוש או הסינון שלך. באפשרותך להוסיף מסעדה חדשה לענן בלחיצה על הכפתור למעלה!
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {processedRestaurants.map((restaurant) => {
              const stars = restaurant.avgRating;
              const hasReviews = restaurant.reviewsCount > 0;
              const recommendationRate = hasReviews 
                ? Math.round((restaurant.likesCount / restaurant.reviewsCount) * 100) 
                : 0;

              return (
                <div 
                  key={restaurant.id} 
                  className="bg-white rounded-2xl shadow-sm hover:shadow-md border border-slate-100 overflow-hidden flex flex-col transition-all duration-300 group hover:-translate-y-1"
                >
                  {/* ראש הכרטיסייה (בלי אימוג'י, עם אייקון מעוצב אחיד) */}
                  <div className="p-5 flex items-start gap-4 border-b border-slate-50 relative">
                    <div className="bg-orange-50 p-3 rounded-xl shrink-0 group-hover:scale-110 transition-transform duration-300">
                      <RestaurantIcon />
                    </div>
                    
                    <div className="flex-1 min-w-0">
                      <span className="inline-block bg-orange-100 text-orange-800 text-[10px] font-bold px-2 py-0.5 rounded-full mb-1">
                        {restaurant.cuisine}
                      </span>
                      <h3 className="font-bold text-lg text-slate-800 truncate" title={restaurant.name}>
                        {restaurant.name}
                      </h3>
                      <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                        <span>📍</span> <span className="truncate">{restaurant.address}</span>
                      </p>
                    </div>
                  </div>

                  {/* גוף הכרטיסייה (מידע ודירוגים) */}
                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <p className="text-sm text-slate-500 line-clamp-3 mb-4 min-h-[4.5rem]">
                      {restaurant.description || "אין תיאור זמין עבור מסעדה זו. מוזמנים להוסיף ביקורת ראשונה ולספר לנו מה אכלתם!"}
                    </p>

                    {/* סטטיסטיקות אהדה ודירוג */}
                    {hasReviews && (
                      <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded-lg">
                        <span>👍</span>
                        <span>{recommendationRate}% מהסועדים אהבו והמליצו!</span>
                      </div>
                    )}

                    {/* מדד הדירוג */}
                    <div className="bg-slate-50 p-3 rounded-xl flex items-center justify-between mb-4">
                      <div className="flex items-center gap-1">
                        <span className="text-amber-400 text-lg">★</span>
                        <span className="text-sm font-bold text-slate-700">
                          {hasReviews ? stars : "חדש!"}
                        </span>
                        {hasReviews && (
                          <span className="text-xs text-slate-400">/5</span>
                        )}
                      </div>
                      
                      <div className="text-xs text-slate-500">
                        {hasReviews ? (
                          <button 
                            onClick={() => setSelectedRestaurantForReviews(restaurant)}
                            className="underline hover:text-orange-500 font-medium"
                          >
                            {restaurant.reviewsCount} חוות דעת
                          </button>
                        ) : (
                          <span>טרם דורג</span>
                        )}
                      </div>

                      {/* כוכבים ויזואליים */}
                      <div className="flex text-amber-400 text-xs gap-0.5">
                        {Array.from({ length: 5 }).map((_, idx) => (
                          <span key={idx} className={idx < Math.round(stars || 0) ? 'opacity-100' : 'opacity-20'}>
                            ★
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* כפתורי פעולה */}
                    <div className="grid grid-cols-2 gap-2 mt-auto">
                      <button 
                        onClick={() => setShowAddReview(restaurant)}
                        className="bg-orange-500 hover:bg-orange-600 text-white py-2 px-3 rounded-xl text-xs font-bold transition-all text-center flex items-center justify-center gap-1"
                      >
                        <span>✍️</span> דרג וספר מה אכלת
                      </button>
                      <button 
                        onClick={() => setSelectedRestaurantForReviews(restaurant)}
                        className="bg-slate-100 hover:bg-slate-200 text-slate-700 py-2 px-3 rounded-xl text-xs font-semibold transition-all text-center flex items-center justify-center gap-1"
                      >
                        <span>💬</span> צפה בביקורות
                      </button>
                    </div>

                  </div>
                </div>
              );
            })}
          </div>
        )}

      </main>

      {/* מודאל: הוספת מסעדה חדשה (ללא שדה אימוג'י) */}
      {showAddRestaurant && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="bg-gradient-to-r from-orange-500 to-amber-500 text-white p-5 flex justify-between items-center">
              <h3 className="font-bold text-lg flex items-center gap-2">
                <span>🏨</span> הוספת מסעדה חדשה לענן
              </h3>
              <button 
                onClick={() => setShowAddRestaurant(false)}
                className="text-white hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddRestaurant} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">שם המסעדה *</label>
                <input 
                  type="text"
                  required
                  placeholder="למשל: פיצרייה איטליאנו"
                  value={newRestaurant.name}
                  onChange={(e) => setNewRestaurant({...newRestaurant, name: e.target.value})}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">סוג מטבח *</label>
                <select
                  value={newRestaurant.cuisine}
                  onChange={(e) => setNewRestaurant({...newRestaurant, cuisine: e.target.value})}
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm bg-white cursor-pointer"
                >
                  {CUISINES.filter(c => c !== "הכל").map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">כתובת / מיקום המסעדה *</label>
                <input 
                  type="text"
                  required
                  placeholder="למשל: רוטשילד 45, תל אביב"
                  value={newRestaurant.address}
                  onChange={(e) => setNewRestaurant({...newRestaurant, address: e.target.value})}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">תיאור קצר</label>
                <textarea 
                  rows="3"
                  placeholder="ספר קצת על המסעדה, מה מומלץ, האווירה ועוד..."
                  value={newRestaurant.description}
                  onChange={(e) => setNewRestaurant({...newRestaurant, description: e.target.value})}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm resize-none"
                ></textarea>
              </div>

              <div className="pt-2 flex gap-3">
                <button 
                  type="submit"
                  className="flex-1 bg-orange-500 hover:bg-orange-600 text-white font-bold py-2.5 rounded-xl text-sm shadow-md transition-all active:scale-95"
                >
                  שמור בענן ☁️
                </button>
                <button 
                  type="button"
                  onClick={() => setShowAddRestaurant(false)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold py-2.5 rounded-xl text-sm transition-all"
                >
                  ביטול
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* מודאל: הוספת ביקורת ודירוג כוכבים + מה אכלתי + אהבתי/לא אהבתי */}
      {showAddReview && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="bg-gradient-to-r from-orange-500 to-amber-500 text-white p-5 flex justify-between items-center">
              <div>
                <span className="text-xs font-semibold opacity-75">הוספת חוות דעת עבור</span>
                <h3 className="font-bold text-lg">{showAddReview.name}</h3>
              </div>
              <button 
                onClick={() => setShowAddReview(null)}
                className="text-white hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddReview} className="p-6 space-y-4">
              
              {/* בחירת דירוג כוכבים */}
              <div className="text-center pb-2 border-b border-slate-100">
                <label className="block text-xs font-bold text-slate-500 mb-1">כמה כוכבים תעניק למסעדה?</label>
                <div className="flex justify-center gap-2">
                  {[1, 2, 3, 4, 5].map((starValue) => (
                    <button
                      key={starValue}
                      type="button"
                      onClick={() => setNewReview({ ...newReview, rating: starValue })}
                      className="text-3xl transition-transform duration-100 active:scale-125 focus:outline-none"
                    >
                      <span className={starValue <= newReview.rating ? "text-amber-400" : "text-slate-200"}>
                        ★
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* האם אהבתי או לא */}
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-2 text-center">האם אהבת את החוויה והאוכל בסה"כ?</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setNewReview({ ...newReview, liked: true })}
                    className={`py-3 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all border ${
                      newReview.liked 
                        ? 'bg-emerald-500 text-white border-emerald-500 shadow-sm' 
                        : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-lg">👍</span> אהבתי מאוד!
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewReview({ ...newReview, liked: false })}
                    className={`py-3 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all border ${
                      !newReview.liked 
                        ? 'bg-rose-500 text-white border-rose-500 shadow-sm' 
                        : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-lg">👎</span> לא אהבתי
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">מה אכלתי? (שם המנה) *</label>
                <input 
                  type="text"
                  required
                  placeholder="למשל: פיצה כמהין, המבורגר אנגוס..."
                  value={newReview.dishEaten}
                  onChange={(e) => setNewReview({...newReview, dishEaten: e.target.value})}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">השם שלך *</label>
                <input 
                  type="text"
                  required
                  placeholder="הכנס שם מלא או כינוי"
                  value={newReview.reviewerName}
                  onChange={(e) => setNewReview({...newReview, reviewerName: e.target.value})}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">תוכן הביקורת שלך *</label>
                <textarea 
                  rows="3"
                  required
                  placeholder="ספר לנו על הטעם, השירות, המחיר והחוויה..."
                  value={newReview.comment}
                  onChange={(e) => setNewReview({...newReview, comment: e.target.value})}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm resize-none"
                ></textarea>
              </div>

              <div className="pt-2 flex gap-3">
                <button 
                  type="submit"
                  className="flex-1 bg-orange-500 hover:bg-orange-600 text-white font-bold py-2.5 rounded-xl text-sm shadow-md transition-all active:scale-95"
                >
                  פרסם דירוג בענן ⭐
                </button>
                <button 
                  type="button"
                  onClick={() => setShowAddReview(null)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold py-2.5 rounded-xl text-sm transition-all"
                >
                  ביטול
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* מודאל: צפייה בביקורות קיימות (כולל פירוט המנה והחוויה) */}
      {selectedRestaurantForReviews && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200 flex flex-col max-h-[85vh]">
            
            <div className="bg-slate-900 text-white p-5 flex justify-between items-center shrink-0">
              <div>
                <span className="text-xs font-semibold text-slate-400">חוות דעת וביקורות עבור</span>
                <h3 className="font-bold text-lg">
                  {selectedRestaurantForReviews.name}
                </h3>
              </div>
              <button 
                onClick={() => setSelectedRestaurantForReviews(null)}
                className="text-white hover:bg-white/10 w-8 h-8 rounded-full flex items-center justify-center font-bold text-lg"
              >
                ✕
              </button>
            </div>

            {/* רשימת הביקורות */}
            <div className="p-6 overflow-y-auto space-y-4 flex-1 bg-slate-50">
              {reviews.filter(r => r.restaurantId === selectedRestaurantForReviews.id).length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-slate-400 text-sm">עדיין אין ביקורות למסעדה זו.</p>
                  <button
                    onClick={() => {
                      const temp = selectedRestaurantForReviews;
                      setSelectedRestaurantForReviews(null);
                      setShowAddReview(temp);
                    }}
                    className="text-orange-500 hover:underline font-bold text-sm mt-2"
                  >
                    היה הראשון לכתוב ביקורת ולספר מה אכלת! ✍️
                  </button>
                </div>
              ) : (
                reviews
                  .filter(r => r.restaurantId === selectedRestaurantForReviews.id)
                  .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
                  .map((review) => (
                    <div key={review.id} className="bg-white p-4 rounded-xl shadow-xs border border-slate-100">
                      <div className="flex justify-between items-start mb-3">
                        <div className="flex items-center gap-2">
                          <span className="w-8 h-8 rounded-full bg-orange-100 text-orange-700 flex items-center justify-center text-xs font-bold">
                            {review.reviewerName ? review.reviewerName.charAt(0) : "א"}
                          </span>
                          <div>
                            <h4 className="font-bold text-slate-700 text-sm">{review.reviewerName}</h4>
                            <span className="text-[10px] text-slate-400">
                              {review.createdAt ? new Date(review.createdAt).toLocaleDateString('he-IL', {
                                year: 'numeric', month: 'long', day: 'numeric'
                              }) : "ללא תאריך"}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1">
                          {/* האם אהבתי/לא אהבתי */}
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${
                            review.liked !== false // תמיכה לאחור בביקורות ישנות שאין להן שדה זה
                              ? 'bg-emerald-100 text-emerald-800' 
                              : 'bg-rose-100 text-rose-800'
                          }`}>
                            {review.liked !== false ? '👍 אהבתי' : '👎 לא אהבתי'}
                          </span>

                          {/* דירוג כוכבים */}
                          <div className="flex text-amber-400 text-xs">
                            {Array.from({ length: 5 }).map((_, idx) => (
                              <span key={idx} className={idx < review.rating ? 'opacity-100' : 'opacity-20'}>
                                ★
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* מה אכלתי */}
                      {review.dishEaten && (
                        <div className="mb-2 text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 w-fit">
                          <span>🍴</span>
                          <span>מנה שהוזמנה: <span className="text-orange-600 font-bold">{review.dishEaten}</span></span>
                        </div>
                      )}

                      <p className="text-sm text-slate-600 bg-slate-50/50 p-3 rounded-lg border border-slate-50 italic">
                        "{review.comment}"
                      </p>
                    </div>
                  ))
              )}
            </div>

            {/* כפתור הוספת דירוג מהיר מהמודאל */}
            <div className="p-4 bg-white border-t border-slate-100 flex gap-3 shrink-0">
              <button
                onClick={() => {
                  const temp = selectedRestaurantForReviews;
                  setSelectedRestaurantForReviews(null);
                  setShowAddReview(temp);
                }}
                className="flex-1 bg-orange-500 hover:bg-orange-600 text-white font-bold py-2.5 rounded-xl text-xs text-center transition-all"
              >
                + הוסף ביקורת ומנה משלך
              </button>
              <button
                onClick={() => setSelectedRestaurantForReviews(null)}
                className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold py-2.5 rounded-xl text-xs text-center transition-all"
              >
                סגור חלון
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="bg-slate-900 text-slate-400 py-8 px-4 text-center text-xs mt-12 border-t border-slate-800">
        <p>© 2026 TasteCloud App. כל הדירוגים והמסעדות נשמרים בענן Firestore של Google.</p>
        <p className="mt-1 text-slate-600">האפליקציה פועלת במצב חי ואינטראקטיבי מלא.</p>
      </footer>

    </div>
  );
}