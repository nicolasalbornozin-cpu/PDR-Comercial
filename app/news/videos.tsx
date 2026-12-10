import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DetailHeader } from '@/components/DetailHeader';
import { NewsVideoFrame } from '@/components/NewsArticleVideo';
import { useNewsContent } from '@/hooks/useNewsContent';
import { colors, spacing, typography } from '@/theme';
import type { NewsArticle } from '@/types';

export default function NewsVideosScreen() {
  const router = useRouter();
  const {video} = useLocalSearchParams<{video?:string}>();
  const {content,loading,error,refresh} = useNewsContent();
  const list = useRef<FlatList<NewsArticle>>(null);
  const [height,setHeight] = useState(0);
  const [page,setPage] = useState(0);
  const [focused,setFocused] = useState(false);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); },[]));
  const videos = useMemo(()=>content.articles.filter(article=>Boolean(article.videoPath))
    .sort((a,b)=>Number(b.id===video)-Number(a.id===video)||b.date.localeCompare(a.date)||Number(b.id)-Number(a.id)),[content.articles,video]);
  const current = Math.min(page,Math.max(0,videos.length-1));

  function go(index: number) {
    list.current?.scrollToOffset({offset:index*height,animated:true});
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}><DetailHeader title="Reels" light /></View>
      {loading && !videos.length ? <ActivityIndicator color={colors.gold}/> : null}
      {error ? <Pressable onPress={refresh} accessibilityRole="button"><Text style={styles.message}>{error} · Reintentar</Text></Pressable> : null}
      {!loading && !error && !videos.length ? <Text style={styles.message}>Aún no hay videos publicados.</Text> : null}
      <View style={styles.viewport} onLayout={event=>setHeight(Math.round(event.nativeEvent.layout.height))}>
        {height>0&&videos.length>0&&<FlatList
          ref={list}
          data={videos}
          extraData={`${focused}/${current}/${height}`}
          keyExtractor={article=>article.id}
          pagingEnabled
          snapToInterval={height}
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={event=>setPage(Math.max(0,Math.min(videos.length-1,Math.round(event.nativeEvent.contentOffset.y/height))))}
          getItemLayout={(_,index)=>({length:height,offset:index*height,index})}
          renderItem={({item,index})=>(
            <View style={[styles.slide,{height}]}>
              {focused&&index===current ? <NewsVideoFrame key={item.id} article={item} maxHeight={Math.max(90,height-108)}/> : null}
              <Pressable accessibilityRole="link" onPress={()=>router.push({pathname:'/news/[id]',params:{id:item.id}})} style={styles.caption}>
                <Text numberOfLines={1} style={styles.category}>{item.category}</Text>
                <Text numberOfLines={2} style={styles.title}>{item.title}</Text>
              </Pressable>
            </View>
          )} />}
      </View>
      {videos.length>1&&<View style={styles.footer}>
        <Pressable accessibilityRole="button" accessibilityLabel="Video anterior" disabled={current===0} onPress={()=>go(current-1)} style={[styles.nav,current===0&&styles.disabled]}>
          <Ionicons name="chevron-up" size={22} color={colors.surface}/>
        </Pressable>
        <Text style={styles.position}>{current+1} de {videos.length}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Siguiente video" disabled={current===videos.length-1} onPress={()=>go(current+1)} style={[styles.nav,current===videos.length-1&&styles.disabled]}>
          <Ionicons name="chevron-down" size={22} color={colors.surface}/>
        </Pressable>
      </View>}
    </SafeAreaView>
  );
}

const styles=StyleSheet.create({
  screen:{flex:1,backgroundColor:'#07130f'},
  header:{paddingHorizontal:spacing.lg},
  viewport:{flex:1},
  slide:{width:'100%',maxWidth:1100,alignSelf:'center',justifyContent:'center',paddingHorizontal:spacing.md,gap:spacing.md},
  caption:{width:'100%',alignSelf:'center',maxWidth:480,paddingHorizontal:spacing.sm},
  category:{fontFamily:typography.sans,color:colors.goldOnDark,fontSize:12,fontWeight:'800'},
  title:{fontFamily:typography.serif,color:colors.surface,fontSize:22,fontWeight:'700'},
  footer:{flexDirection:'row',justifyContent:'center',alignItems:'center',gap:spacing.lg,paddingVertical:spacing.sm},
  nav:{width:44,height:44,borderRadius:22,backgroundColor:'#124635',alignItems:'center',justifyContent:'center'},
  disabled:{opacity:0.35},
  position:{fontFamily:typography.sans,color:colors.surface,fontSize:13},
  message:{fontFamily:typography.sans,color:colors.surface,textAlign:'center',padding:spacing.lg},
});
