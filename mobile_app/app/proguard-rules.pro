# R8 rules for release builds.
# Retrofit, OkHttp, Coil and kotlinx.serialization ship their own consumer
# rules; the rules below cover this app's own code that is reached by
# reflection or by generated serializers.

# Keep line numbers so crash reports stay readable; hide original file names.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# kotlinx.serialization: keep generated serializers of the app's models.
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.**
-keepclassmembers @kotlinx.serialization.Serializable class com.example.vruttaant.** {
    *** Companion;
    *** INSTANCE;
    kotlinx.serialization.KSerializer serializer(...);
}
-keepclasseswithmembers class com.example.vruttaant.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep class com.example.vruttaant.data.model.** { *; }

# Retrofit service interfaces are implemented by dynamic proxies.
-keepattributes Signature, Exceptions, RuntimeVisibleAnnotations, RuntimeVisibleParameterAnnotations, AnnotationDefault
-keep,allowobfuscation interface com.example.vruttaant.data.api.** { *; }
-keep,allowobfuscation,allowshrinking class kotlin.coroutines.Continuation
-keep,allowobfuscation,allowshrinking class retrofit2.Response

# Firebase Messaging service is referenced from the manifest (kept by AAPT),
# listed here for clarity.
-keep class com.example.vruttaant.service.MyFirebaseMessagingService
