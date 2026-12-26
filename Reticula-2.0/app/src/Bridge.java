import java.io.*;
import java.nio.file.*;
import java.util.*;
import org.gavrog.apps._3dt.Document;
import org.gavrog.apps.systre.SystreCmdline;
import org.gavrog.joss.geometry.Vector;
import org.gavrog.joss.geometry.Point;
import org.gavrog.joss.tilings.Tiling.*;
import org.gavrog.joss.pgraphs.io.Net;
import org.gavrog.joss.pgraphs.basic.*;
import org.gavrog.joss.pgraphs.embed.ProcessedNet;

/** Local, single-job adapter. All paths are private to the job's working directory. */
public class Bridge {
    static PrintWriter out;
    static String coords(double[] p) { return Arrays.toString(p); }
    static double[] xyz(Point p){ return p.getCoordinates().asDoubleArray()[0]; }
    static String moved(double[] p, Vector shift, Document d){
        double[] v=((Vector)shift.times(d.getEmbedderToWorld())).asDoubleArray();
        for(int i=0;i<v.length;++i) v[i]+=p[i];
        return coords(v);
    }
    static void geometry(Document d) throws Exception {
        out.println("group "+d.getGroupName());
        out.println("signature "+d.getSignature());
        out.println("transitivity "+d.getTransitivity());
        out.println("ds "+d.getSymbol());
        out.println("cell "+Arrays.deepToString(d.getUnitCellVectors()));
        out.println("origin "+coords(d.getOrigin()));
        Skeleton g=d.getNet();
        for(IEdge e:g.edges()){
            for(Vector v:d.centerIntoUnitCell(e)){
                out.println("edge ["+moved(xyz(d.edgeSourcePoint(e)),v,d)+","+moved(xyz(d.edgeTargetPoint(e)),v,d)+","+e.source().degree()+","+e.target().degree()+"]");
            }
        }
        for(Tile t:d.getTiles()) for(Vector v:d.centerIntoUnitCell(t)){
            out.println("tile ["+t.getKind()+","+moved(d.cornerPosition(3,t.getChamber()),v,d)+","+t.getIndex()+"]");
            for(int i=0;i<t.size();i++){
                Facet f=t.facet(i);
                StringJoiner face=new StringJoiner(",","[","]");
                for(int j=0;j<f.size();j++) face.add(moved(d.cornerPosition(0,f.chamber(j)),v,d));
                out.println("face "+face);
                // The opposite tile may be in another primitive cell.
                Tile next=t.neighbor(i);
                Vector target=(Vector)v.plus(t.neighborShift(i));
                out.println("across ["+next.getIndex()+","+f.opposite().getIndex()+","+
                    moved(d.cornerPosition(3,next.getChamber()),target,d)+"]");
            }
        }
        out.println("complete yes");
    }
    static void save(ProcessedNet p,boolean full,String path)throws Exception{
        try(Writer w=new OutputStreamWriter(new FileOutputStream(path),"UTF-8")){
            p.writeEmbedding(w,true,full,p.getName());
        }
    }
    public static void main(String[] args)throws Exception{
        Locale.setDefault(Locale.US);
        String path=args[0],options=args[1];
        Net n;
        Document doc=null;
        if(options.contains("T")){
            doc=Document.load(path).get(0);
            doc.setUseMaximalSymmetry(options.contains("M"));
            doc.setUsePrimitiveCell(options.contains("P"));
            doc.setRelaxCoordinates(!options.contains("F"));
            n=new Net(doc.getNet(),doc.getName()==null?"tiling":doc.getName(),doc.getGroupName());
        } else if(path.endsWith(".key")){
            String key=new String(Files.readAllBytes(Paths.get(path)),"UTF-8").trim();
            n=new Net(PeriodicGraph.fromInvariantString(key),"key","P1");
        } else {
            n=Net.iterator(path).next();
            if(!n.isOk())throw n.getErrors().next();
        }
        if(doc!=null && n.getDimension()==3){
            try(PrintWriter w=new PrintWriter("geom","UTF-8")){
                out=w;
                geometry(doc);
            }catch(Exception e){ System.err.println("3dt: "+e); }
        }
        SystreCmdline s=new SystreCmdline();
        s.setComputePointSymbols(options.contains("W"));
        s.setUseOriginalEmbedding(options.contains("O"));
        s.setRelaxPositions(!options.contains("F"));
        s.setOutputSystreKey(true);
        if(Files.exists(Paths.get("custom.arc")))s.processArchive("custom.arc");
        for(Iterator<String> it=n.getWarnings();it.hasNext();)System.out.println("Warning: "+it.next());
        s.processGraph(n,n.getName()==null?"net":n.getName(),true);
        ProcessedNet p=s.getLastStructure();
        if(p!=null){
            try(Writer w=new FileWriter("result.arc")){s.writeInternalArchive(w);}
            if(p.hasEmbedding()){
                save(p,true,"full.cgd");
                save(p,false,"standard.cgd");
            }
        }
    }
}
