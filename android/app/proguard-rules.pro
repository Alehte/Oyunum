# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Uncomment this to preserve the line number information for
# debugging stack traces.
#-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to
# hide the original source file name.
#-renamesourcefileattribute SourceFile

# --- All in Together: minifyEnabled tekrar acilirsa diye (su an release'te kapali) ---
-keepattributes SourceFile,LineNumberTable,*Annotation*,Signature,InnerClasses,EnclosingMethod

# WorkManager + Room: WorkDatabase_Impl yansima ile (Class.forName + newInstance) olusturulur.
# R8 full mode bos kurucuyu silerse androidx.startup acilista cokuyor.
-keep class androidx.work.** { *; }
-keep class * extends androidx.room.RoomDatabase { <init>(); *; }
-keep class androidx.room.** { *; }
-keep class androidx.startup.** { *; }
-keep class * implements androidx.startup.Initializer { <init>(); }

# AdMob / Google Mobile Ads (next-gen SDK + eski gms paketleri) ve UMP
-keep class com.google.android.gms.ads.** { *; }
-keep class com.google.android.libraries.ads.** { *; }
-keep class com.google.android.ump.** { *; }

# Capacitor cekirdegi, eklentiler ve JS koprusu
-keep class com.getcapacitor.** { *; }
-keep class com.alehte.allintogether.** { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
