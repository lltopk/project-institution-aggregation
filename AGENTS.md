
每个sql变更都必须放在根目录的Scripts目录下, 格式为Scripts/日期.序号_描述.sql的形式， 然后同步追加到全量sql文件中： Scripts/full-db.sql， 修改/添加完sql之后帮我直接执行

核心代码/主流程要写注释，如果代码有修改需要同步更新注释