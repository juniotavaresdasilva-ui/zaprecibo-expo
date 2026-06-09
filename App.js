import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, FlatList, KeyboardAvoidingView, Linking, Modal, Platform, Pressable,
  SafeAreaView, ScrollView, Share, StatusBar, StyleSheet, Text, TextInput,
  TouchableOpacity, View
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';

const STORAGE_KEY = '@zaprecibo:v3';

function onlyNumbers(text) { return String(text || '').replace(/\D/g, ''); }
function parseMoney(text) { return Number(onlyNumbers(text) || '0') / 100; }
function formatMoney(value) { return Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
function todayBR() { return new Date().toLocaleDateString('pt-BR'); }

function receiptText(r) {
  return [
    '🧾 RECIBO', '',
    `Cliente: ${r.cliente}`,
    r.documento ? `CPF/CNPJ: ${r.documento}` : '',
    `Valor: ${formatMoney(r.valor)}`,
    `Serviço: ${r.descricao}`,
    `Cidade: ${r.cidade}`,
    `Data: ${r.data}`,
    '', 'Gerado pelo ZapRecibo'
  ].filter(Boolean).join('\n');
}

export default function App() {
  const [recibos, setRecibos] = useState([]);
  const [selected, setSelected] = useState(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);

  const [cliente, setCliente] = useState('');
  const [documento, setDocumento] = useState('');
  const [valor, setValor] = useState('');
  const [descricao, setDescricao] = useState('');
  const [cidade, setCidade] = useState('');

  useEffect(() => { load(); }, []);

  async function load() {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) setRecibos(JSON.parse(raw));
  }

  async function saveAll(next) {
    setRecibos(next);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }

  function clearForm() {
    setCliente(''); setDocumento(''); setValor(''); setDescricao('');
  }

  async function saveReceipt() {
    if (busy) return;
    const money = parseMoney(valor);
    if (!cliente.trim()) return Alert.alert('Atenção', 'Informe o nome do cliente.');
    if (money <= 0) return Alert.alert('Atenção', 'Informe o valor.');
    if (!descricao.trim()) return Alert.alert('Atenção', 'Informe a descrição.');
    if (!cidade.trim()) return Alert.alert('Atenção', 'Informe a cidade.');

    setBusy(true);
    const r = {
      id: String(Date.now()),
      cliente: cliente.trim(),
      documento: documento.trim(),
      valor: money,
      descricao: descricao.trim(),
      cidade: cidade.trim(),
      data: todayBR()
    };
    const next = [r, ...recibos];
    await saveAll(next);
    setBusy(false);
    setCreating(false);
    setSelected(r);
    clearForm();
  }

  async function deleteReceipt(r) {
    await saveAll(recibos.filter(x => x.id !== r.id));
    setSelected(null);
  }

  async function copyReceipt(r) {
    await Clipboard.setStringAsync(receiptText(r));
    Alert.alert('Copiado', 'Texto do recibo copiado.');
  }

  async function sendWhatsApp(r) {
    const text = encodeURIComponent(receiptText(r));
    const appUrl = `whatsapp://send?text=${text}`;
    const webUrl = `https://wa.me/?text=${text}`;
    try {
      const can = await Linking.canOpenURL(appUrl);
      if (can) return Linking.openURL(appUrl);
      return Linking.openURL(webUrl);
    } catch (e) {
      await copyReceipt(r);
      Alert.alert('Atenção', 'Não abriu o WhatsApp. O texto foi copiado.');
    }
  }

  async function shareOther(r) {
    await Share.share({ message: receiptText(r) });
  }

  const total = useMemo(() => recibos.reduce((s, r) => s + Number(r.valor || 0), 0), [recibos]);

  if (creating) {
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar barStyle="light-content" backgroundColor="#075E54" />
        <View style={styles.header}>
          <TouchableOpacity onPress={() => setCreating(false)} style={styles.backBtn}><Text style={styles.backText}>‹ Voltar</Text></TouchableOpacity>
          <Text style={styles.headerTitle}>Novo recibo</Text><View style={{width:80}} />
        </View>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{flex:1}}>
          <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
            <Input label="Nome do cliente" value={cliente} onChangeText={setCliente} placeholder="Ex.: Maria Silva" />
            <Input label="CPF/CNPJ opcional" value={documento} onChangeText={setDocumento} placeholder="Opcional" keyboardType="number-pad" />
            <Input label="Valor do recibo" value={valor} onChangeText={(t)=>setValor(formatMoney(parseMoney(t)))} placeholder="R$ 0,00" keyboardType="number-pad" />
            <Input label="Descrição do serviço" value={descricao} onChangeText={setDescricao} placeholder="Ex.: Instalação, manutenção..." multiline />
            <Input label="Cidade" value={cidade} onChangeText={setCidade} placeholder="Ex.: Belo Horizonte" />
            <TouchableOpacity activeOpacity={0.8} style={styles.primaryButton} onPress={saveReceipt} disabled={busy}>
              <Text style={styles.primaryButtonText}>{busy ? 'Salvando...' : 'Salvar recibo'}</Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor="#075E54" />
      <View style={styles.homeHeader}>
        <View style={styles.logoBox}><Text style={styles.logoText}>ZR</Text></View>
        <View style={{flex:1}}><Text style={styles.appTitle}>ZapRecibo</Text><Text style={styles.appSub}>Recibos rápidos para compartilhar</Text></View>
      </View>

      <FlatList
        data={recibos}
        keyExtractor={(item)=>item.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={<><View style={styles.summary}><Text style={styles.summaryLabel}>Total de recibos</Text><Text style={styles.summaryNumber}>{recibos.length}</Text><Text style={styles.summaryMoney}>Somados: {formatMoney(total)}</Text></View><Text style={styles.sectionTitle}>Recibos salvos</Text></>}
        ListEmptyComponent={<View style={styles.empty}><Text style={styles.emptyTitle}>Nenhum recibo ainda</Text><Text style={styles.emptyText}>Toque em “Novo recibo” para começar.</Text></View>}
        renderItem={({item}) => (
          <TouchableOpacity activeOpacity={0.75} style={styles.card} onPress={()=>setSelected(item)}>
            <View style={{flex:1}}><Text style={styles.cardTitle}>{item.cliente}</Text><Text style={styles.cardText}>{item.descricao}</Text><Text style={styles.cardDate}>{item.data}</Text></View>
            <Text style={styles.cardValue}>{formatMoney(item.valor)}</Text>
          </TouchableOpacity>
        )}
      />

      <TouchableOpacity activeOpacity={0.85} style={styles.fab} onPress={()=>setCreating(true)}><Text style={styles.fabText}>+ Novo recibo</Text></TouchableOpacity>

      <Modal visible={!!selected} transparent animationType="slide" onRequestClose={()=>setSelected(null)}>
        <View style={styles.overlay}>
          <Pressable style={styles.overlayTop} onPress={()=>setSelected(null)} />
          <View style={styles.modal}>
            {selected && <>
              <ReceiptPreview recibo={selected} />
              <TouchableOpacity activeOpacity={0.8} style={styles.primaryButton} onPress={()=>sendWhatsApp(selected)}><Text style={styles.primaryButtonText}>Enviar pelo WhatsApp</Text></TouchableOpacity>
              <TouchableOpacity activeOpacity={0.8} style={styles.secondaryButton} onPress={()=>shareOther(selected)}><Text style={styles.secondaryButtonText}>Compartilhar em outro app</Text></TouchableOpacity>
              <TouchableOpacity activeOpacity={0.8} style={styles.secondaryButton} onPress={()=>copyReceipt(selected)}><Text style={styles.secondaryButtonText}>Copiar texto</Text></TouchableOpacity>
              <View style={styles.row}><TouchableOpacity style={styles.textBtn} onPress={()=>deleteReceipt(selected)}><Text style={styles.deleteText}>Excluir</Text></TouchableOpacity><TouchableOpacity style={styles.textBtn} onPress={()=>setSelected(null)}><Text style={styles.closeText}>Fechar</Text></TouchableOpacity></View>
            </>}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function Input({label, value, onChangeText, placeholder, keyboardType, multiline}) {
  return <View style={styles.inputWrap}><Text style={styles.label}>{label}</Text><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} keyboardType={keyboardType || 'default'} multiline={multiline} style={[styles.input, multiline ? styles.textArea : null]} /></View>;
}

function ReceiptPreview({recibo}) {
  return <View style={styles.receipt}><View style={styles.receiptHeader}><Text style={styles.receiptHeaderTitle}>RECIBO</Text><Text style={styles.receiptHeaderValue}>{formatMoney(recibo.valor)}</Text></View><View style={styles.receiptBody}><Line title="PAGADOR" value={recibo.cliente}/>{!!recibo.documento && <Line title="CPF/CNPJ" value={recibo.documento}/>}<Line title="DESCRIÇÃO" value={recibo.descricao}/><Line title="CIDADE" value={recibo.cidade}/><Line title="DATA" value={recibo.data}/><View style={styles.signature}><View style={styles.signatureLine}/><Text style={styles.signatureText}>Assinatura do emissor</Text></View></View><View style={styles.receiptFooter}><Text style={styles.receiptFooterText}>Gerado pelo ZapRecibo</Text></View></View>;
}

function Line({title, value}) {
  return <View style={styles.receiptLine}><Text style={styles.receiptLabel}>{title}</Text><Text style={styles.receiptValue}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  safe:{flex:1,backgroundColor:'#F5F6F8'}, header:{backgroundColor:'#075E54',paddingHorizontal:16,paddingVertical:16,flexDirection:'row',alignItems:'center',justifyContent:'space-between'}, backBtn:{width:80}, backText:{color:'#fff',fontSize:18,fontWeight:'900'}, headerTitle:{color:'#fff',fontSize:20,fontWeight:'900'},
  homeHeader:{backgroundColor:'#075E54',paddingHorizontal:18,paddingVertical:24,flexDirection:'row',alignItems:'center',gap:14}, logoBox:{width:70,height:70,borderRadius:20,backgroundColor:'#fff',alignItems:'center',justifyContent:'center'}, logoText:{color:'#075E54',fontSize:28,fontWeight:'900'}, appTitle:{color:'#fff',fontSize:31,fontWeight:'900'}, appSub:{color:'#DCF8C6',marginTop:4,fontSize:14},
  list:{padding:16,paddingBottom:110}, summary:{backgroundColor:'#fff',borderRadius:22,padding:20,marginBottom:22,borderWidth:1,borderColor:'#E0E5E9'}, summaryLabel:{color:'#5E6C75',fontWeight:'800'}, summaryNumber:{color:'#075E54',fontSize:42,fontWeight:'900'}, summaryMoney:{color:'#121B22',fontSize:16,fontWeight:'800'}, sectionTitle:{color:'#121B22',fontSize:22,fontWeight:'900',marginBottom:12},
  empty:{backgroundColor:'#fff',borderRadius:18,padding:24,alignItems:'center'}, emptyTitle:{color:'#121B22',fontSize:18,fontWeight:'900'}, emptyText:{color:'#5E6C75',textAlign:'center',marginTop:8},
  card:{backgroundColor:'#fff',borderRadius:18,padding:16,marginBottom:12,borderWidth:1,borderColor:'#E0E5E9',flexDirection:'row',gap:10}, cardTitle:{color:'#121B22',fontSize:17,fontWeight:'900'}, cardText:{color:'#5E6C75',marginTop:4}, cardDate:{color:'#8A9AA4',marginTop:6,fontSize:12}, cardValue:{color:'#075E54',fontWeight:'900'},
  fab:{position:'absolute',right:18,bottom:24,backgroundColor:'#075E54',paddingHorizontal:22,paddingVertical:16,borderRadius:28,elevation:4}, fabText:{color:'#fff',fontWeight:'900',fontSize:16},
  form:{padding:16,paddingBottom:40}, inputWrap:{marginBottom:14}, label:{color:'#121B22',fontWeight:'900',marginBottom:7}, input:{backgroundColor:'#fff',borderWidth:1,borderColor:'#D8E0E5',borderRadius:15,paddingHorizontal:14,paddingVertical:13,fontSize:16,color:'#121B22'}, textArea:{height:105,textAlignVertical:'top'},
  primaryButton:{backgroundColor:'#075E54',borderRadius:16,paddingVertical:15,alignItems:'center',marginTop:10}, primaryButtonText:{color:'#fff',fontWeight:'900',fontSize:16}, secondaryButton:{backgroundColor:'#DCF8C6',borderRadius:16,paddingVertical:14,alignItems:'center',marginTop:8}, secondaryButtonText:{color:'#075E54',fontWeight:'900',fontSize:15},
  overlay:{flex:1,backgroundColor:'rgba(0,0,0,.55)',justifyContent:'flex-end'}, overlayTop:{flex:1}, modal:{backgroundColor:'#F5F6F8',borderTopLeftRadius:26,borderTopRightRadius:26,padding:16}, row:{flexDirection:'row',marginTop:4}, textBtn:{flex:1,paddingVertical:14,alignItems:'center'}, deleteText:{color:'#C62828',fontWeight:'900'}, closeText:{color:'#5E6C75',fontWeight:'900'},
  receipt:{backgroundColor:'#fff',borderRadius:20,overflow:'hidden',borderWidth:1,borderColor:'#D8E0E5'}, receiptHeader:{backgroundColor:'#075E54',padding:16,flexDirection:'row',justifyContent:'space-between'}, receiptHeaderTitle:{color:'#fff',fontSize:20,fontWeight:'900'}, receiptHeaderValue:{color:'#fff',fontSize:20,fontWeight:'900'}, receiptBody:{padding:16}, receiptLine:{marginBottom:13}, receiptLabel:{color:'#5E6C75',fontSize:12,fontWeight:'900'}, receiptValue:{color:'#121B22',marginTop:4,fontSize:16,fontWeight:'600'}, signature:{alignItems:'flex-end',marginTop:14}, signatureLine:{width:180,height:1.5,backgroundColor:'#121B22'}, signatureText:{width:180,textAlign:'center',marginTop:4,fontSize:12}, receiptFooter:{backgroundColor:'#F5F6F8',padding:10,alignItems:'center'}, receiptFooterText:{color:'#5E6C75',fontWeight:'800'}
});
